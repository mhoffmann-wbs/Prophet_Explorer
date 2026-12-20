// Texts of the "Show the Python code" panels (src/ui/python/PythonPanel.tsx).

export const PYTHON_TEXT = {
  summary: 'Show the Python code',
  model:
    'The same model with the real Prophet library, built from the settings you see. It updates as you change them. Prophet does not run in the browser: run the script locally, or download the notebook and open it in Google Colab. The app fits the same model with its own optimiser, so its numbers can differ from Prophet’s in the last decimal.',
  data: 'The same view with pandas and matplotlib, built from the current settings. Run it locally, or download the notebook and open it in Google Colab.',
  copy: 'Copy',
  copied: 'Copied',
  download: 'Download .py',
  notebook: 'Download notebook',
  notebookHelp: 'A Jupyter notebook with one cell per step. Open it in Google Colab (File → Upload notebook), where Prophet is already installed, or in Jupyter on your own machine.',
  /** First cell of a downloaded notebook. */
  notebookIntro: (what: string) =>
    `${what} Made by Prophet Explorer from the settings on the page. Run the cells from top to bottom. In Google Colab everything is already installed, and the first cell finishes at once. The data is loaded from the app's GitHub repository.`,
}
