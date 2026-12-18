"""NFL calendar for the export scripts. Reads src/data/nfl_schedule.json, the same file the TS engine uses."""

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
SEASONS = json.loads((ROOT / "src/data/nfl_schedule.json").read_text())["seasons"]
DRAFT_DATES = [s["draft"] for s in SEASONS]
SB_DATES = [s["superBowl"] for s in SEASONS]


def load_trends() -> pd.DataFrame:
    df = pd.read_csv(ROOT / "src/data/nfl_daily_trends.csv", parse_dates=["ds"])
    return df.sort_values("ds").reset_index(drop=True)


def phase_flags(ds: pd.Series) -> dict[str, np.ndarray]:
    """pre/reg/post/on/off season flags (same rules as the original nfl_schedule.py)."""
    d = pd.to_datetime(ds)
    pre = np.zeros(len(d), bool)
    reg = np.zeros(len(d), bool)
    post = np.zeros(len(d), bool)
    for s in SEASONS:
        p, r, q, sb = (pd.Timestamp(s[k]) for k in ("preseason", "regular", "postseason", "superBowl"))
        pre |= ((d >= p) & (d < r)).to_numpy()
        reg |= ((d >= r) & (d < q)).to_numpy()
        post |= ((d >= q) & (d <= sb)).to_numpy()
    future = (d > pd.Timestamp(SEASONS[-1]["superBowl"])).to_numpy()
    if future.any():
        months = d[future].dt.month.to_numpy()
        pre[future] = months == 8
        reg[future] = np.isin(months, [9, 10, 11, 12])
        post[future] = np.isin(months, [1, 2])
    return {
        "pre_season": pre,
        "reg_season": reg,
        "post_season": post,
        "on_season": reg | post,
        "off_season": ~(pre | reg | post),
    }
