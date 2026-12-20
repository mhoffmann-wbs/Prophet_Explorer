"""Fit real Prophet on reference configs and write src/sim/__fixtures__/<id>.json for the TS fidelity tests.

Mirrors ProphetModelRunner in neural-net-playground/pages/ts_prophet.py: built-in seasonalities off, yearly added
manually (period 365.25), conditional weekly per NFL phase, the season regressor, Super Bowl / Draft holidays,
optional country holidays, linear or logistic growth (floor 0).

    .venv/bin/python scripts/export_reference.py            # all configs
    .venv/bin/python scripts/export_reference.py plain      # only ids containing "plain"

Each fixture holds the config (same shape as the TS ProphetConfig), Prophet's scaling, the fitted parameters with
the names of the seasonal feature columns, validation / training metrics and every 3rd forecast row (3 and 7 are
coprime, so every weekday still appears) with all component columns.
"""

import copy
import json
import logging
import sys
import time

import numpy as np
import pandas as pd
import prophet
from nfl import DRAFT_DATES, ROOT, SB_DATES, load_trends, phase_flags
from prophet import Prophet

logging.getLogger("cmdstanpy").setLevel(logging.WARNING)
OUT = ROOT / "src/sim/__fixtures__"
ROW_STRIDE = 3

DEFAULT = {
    "validation": True,
    "periods": 365,
    "growth": "linear",
    "cap": 150.0,
    "seasonalityMode": "additive",
    "yearly": {"on": True, "fourier": 10},
    "weekly": {"on": False, "fourier": 5, "conditional": False, "preseason": False, "postseason": False},
    "regressor": {"on": False, "preseason": 0.0, "postseason": 1.0, "priorScale": 10.0},
    "superBowl": {"on": False, "lower": 1, "upper": 1},
    "draft": {"on": False, "lower": 1, "upper": 2},
    "countryHolidays": None,
    "holidaysPriorScale": 10.0,
    "changepointPriorScale": 0.05,
    "changepointRange": 0.8,
    "seasonalityPriorScale": 10.0,
}


def cfg(**changes) -> dict:
    c = copy.deepcopy(DEFAULT)
    for key, value in changes.items():
        c[key] = {**c[key], **value} if isinstance(value, dict) else value
    return c


EVENTS = {"superBowl": {"on": True}, "draft": {"on": True}}
WEEKLY = {"weekly": {"on": True}}
REG = {"regressor": {"on": True}}

FULL_CALENDAR = {
    "weekly": {"on": True, "conditional": True, "preseason": True, "postseason": True},
    "regressor": {"on": True, "preseason": 0.3, "postseason": 1.5},
    **EVENTS,
}

# The setups from PLAN.md (in scoreboard order), then edge configs that exercise the rest of the engine.
CONFIGS = {
    "setup-1-trend-only": cfg(yearly={"on": False}),
    "setup-2-yearly": cfg(),
    "setup-3-weekly": cfg(**WEEKLY),
    "setup-4-events": cfg(**WEEKLY, **EVENTS),
    "setup-5-regressor": cfg(**WEEKLY, **EVENTS, **REG),
    "setup-6-conditional-weekly": cfg(weekly={"on": True, "conditional": True}, **EVENTS),
    "setup-7-full-calendar": cfg(**FULL_CALENDAR),
    "setup-8-multiplicative": cfg(**FULL_CALENDAR, seasonalityMode="multiplicative"),
    "setup-9-over-flexible": cfg(**WEEKLY, **EVENTS, changepointPriorScale=0.5, changepointRange=0.95),
    "edge-logistic": cfg(**WEEKLY, **EVENTS, growth="logistic", cap=150.0),
    "edge-us-holidays": cfg(**WEEKLY, countryHolidays="US", holidaysPriorScale=1.0),
    "edge-wide-windows-low-priors": cfg(
        superBowl={"on": True, "lower": 7, "upper": 3},
        draft={"on": True, "lower": 0, "upper": 5},
        yearly={"on": True, "fourier": 25},
        seasonalityPriorScale=0.5,
        holidaysPriorScale=0.1,
        changepointRange=0.95,
    ),
    "edge-forecast-mode": cfg(**WEEKLY, **EVENTS, **REG, validation=False, periods=730),
}

# Event-days MAE: validation days within +-EVENT_RADIUS of a Super Bowl or Draft. The yearly MAE averages over 365
# days and hides what the event holidays do.
EVENT_RADIUS = 3


def event_mask(ds: pd.Series) -> np.ndarray:
    days = {pd.Timestamp(d) + pd.Timedelta(days=k) for d in SB_DATES + DRAFT_DATES for k in range(-EVENT_RADIUS, EVENT_RADIUS + 1)}
    return ds.isin(days).to_numpy()


def add_features(df: pd.DataFrame, c: dict) -> pd.DataFrame:
    df = df.copy()
    for name, flag in phase_flags(df["ds"]).items():
        df[name] = flag
    if c["regressor"]["on"]:
        r = c["regressor"]
        df["nfl_season_regressor"] = np.where(
            df["reg_season"], 1.0,
            np.where(df["post_season"], r["postseason"], np.where(df["pre_season"], r["preseason"], 0.0)),
        )
    if c["growth"] == "logistic":
        df["cap"] = c["cap"]
        df["floor"] = 0.0
    return df


def holidays_df(c: dict) -> pd.DataFrame | None:
    parts = []
    for name, key, dates in (("superbowl", "superBowl", SB_DATES), ("nfl_draft", "draft", DRAFT_DATES)):
        if c[key]["on"]:
            parts.append(pd.DataFrame({
                "holiday": name, "ds": pd.to_datetime(dates),
                "lower_window": -c[key]["lower"], "upper_window": c[key]["upper"],
            }))
    return pd.concat(parts, ignore_index=True) if parts else None


def build_model(c: dict) -> Prophet:
    m = Prophet(
        growth=c["growth"],
        yearly_seasonality=False,
        weekly_seasonality=False,
        daily_seasonality=False,
        holidays=holidays_df(c),
        changepoint_prior_scale=c["changepointPriorScale"],
        changepoint_range=c["changepointRange"],
        seasonality_mode=c["seasonalityMode"],
        holidays_prior_scale=c["holidaysPriorScale"],
    )
    if c["countryHolidays"]:
        m.add_country_holidays(country_name=c["countryHolidays"])
    if c["regressor"]["on"]:
        m.add_regressor("nfl_season_regressor", mode=c["seasonalityMode"], prior_scale=c["regressor"]["priorScale"])
    sp = c["seasonalityPriorScale"]
    if c["yearly"]["on"]:
        m.add_seasonality("yearly", period=365.25, fourier_order=c["yearly"]["fourier"], prior_scale=sp)
    w = c["weekly"]
    if w["on"] and not w["conditional"]:
        m.add_seasonality("weekly", period=7, fourier_order=w["fourier"], prior_scale=sp)
    elif w["on"]:
        on_cond = "reg_season" if w["postseason"] else "on_season"
        m.add_seasonality("weekly_on_season", period=7, fourier_order=w["fourier"], prior_scale=sp, condition_name=on_cond)
        if w["preseason"]:
            m.add_seasonality("weekly_pre_season", period=7, fourier_order=w["fourier"], prior_scale=sp, condition_name="pre_season")
        if w["postseason"]:
            m.add_seasonality("weekly_post_season", period=7, fourier_order=w["fourier"], prior_scale=sp, condition_name="post_season")
        m.add_seasonality("weekly_off_season", period=7, fourier_order=3, prior_scale=sp, condition_name="off_season")
    return m


def r4(values) -> list[float]:
    return [round(float(v), 4) for v in np.asarray(values, dtype=float).ravel()]


def run(cid: str, c: dict, data: pd.DataFrame) -> dict:
    n_val = c["periods"] if c["validation"] else 0
    train = data.iloc[: len(data) - n_val] if n_val else data
    m = build_model(c)
    t0 = time.perf_counter()
    m.fit(add_features(train, c))
    fit_s = time.perf_counter() - t0

    np.random.seed(0)
    future = add_features(m.make_future_dataframe(periods=c["periods"]), c)
    fc = m.predict(future)

    feats, prior_scales, _, modes = m.make_all_seasonality_features(m.history)
    y_fit = fc["yhat"].to_numpy()[: len(train)]
    metrics = {
        "trainMae": float(np.mean(np.abs(train["y"].to_numpy() - y_fit))),
        "trainRmse": float(np.sqrt(np.mean((train["y"].to_numpy() - y_fit) ** 2))),
    }
    if n_val:
        err = data["y"].to_numpy()[-n_val:] - fc["yhat"].to_numpy()[-n_val:]
        ev = event_mask(data["ds"].iloc[-n_val:])
        metrics |= {
            "mae": float(np.mean(np.abs(err))),
            "rmse": float(np.sqrt(np.mean(err**2))),
            "eventMae": float(np.mean(np.abs(err[ev]))),
            "eventDays": int(ev.sum()),
        }

    skip = {"ds", "cap", "floor"} | {col for col in fc.columns if col.endswith(("_lower", "_upper")) and col not in ("yhat_lower", "yhat_upper", "trend_lower", "trend_upper")}
    cols = [col for col in fc.columns if col not in skip]
    rows = fc.iloc[::ROW_STRIDE]
    p = m.params
    return {
        "_note": f"Generated by scripts/export_reference.py with prophet {prophet.__version__}. Do not edit by hand.",
        "id": cid,
        "config": c,
        "scaling": {
            "yScale": float(m.y_scale),
            "regressor": {k: [v["mu"], v["std"]] for k, v in m.extra_regressors.items()},
            "start": m.start.strftime("%Y-%m-%d"),
            "tScaleDays": m.t_scale.total_seconds() / 86400,
            "nTrain": len(train),
        },
        "changepoints": [d.strftime("%Y-%m-%d") for d in m.changepoints],
        "params": {
            "k": float(p["k"][0, 0]),
            "m": float(p["m"][0, 0]),
            "sigmaObs": float(p["sigma_obs"][0, 0]),
            "delta": [float(v) for v in p["delta"][0]] if p["delta"].size else [],
            "beta": [float(v) for v in p["beta"][0]],
            "betaNames": list(feats.columns),
            "priorScales": [float(v) for v in prior_scales],
        },
        # Component names per mode, incl. the group components (holidays, additive_terms, extra_regressors_*).
        "modes": {mode: sorted(set(names)) for mode, names in modes.items()},
        "trainHolidays": list(m.train_holiday_names) if m.train_holiday_names is not None else [],
        "metrics": metrics,
        "fitSeconds": round(fit_s, 2),
        "forecast": {"stride": ROW_STRIDE, "ds": [d.strftime("%Y-%m-%d") for d in rows["ds"]], **{col: r4(rows[col]) for col in cols}},
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    data = load_trends()
    only = sys.argv[1:]
    for cid, c in CONFIGS.items():
        if only and not any(o in cid for o in only):
            continue
        fx = run(cid, c, data)
        (OUT / f"{cid}.json").write_text(json.dumps(fx, separators=(",", ":")) + "\n")
        mt = fx["metrics"]
        nan = float("nan")
        print(
            f"{cid:30s} val MAE {mt.get('mae', nan):6.2f}  RMSE {mt.get('rmse', nan):6.2f}  "
            f"event-days MAE {mt.get('eventMae', nan):5.2f}  train MAE {mt['trainMae']:5.2f}  fit {fx['fitSeconds']}s",
            flush=True,
        )


if __name__ == "__main__":
    main()
