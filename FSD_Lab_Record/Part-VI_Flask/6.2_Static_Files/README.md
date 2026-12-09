# 6.2 Loading static files (HTML, CSS, JavaScript)

**AIM:** Load HTML, CSS and JavaScript files into Flask.

## Prerequisites
Python 3.9+ and pip.

## Run on Linux (terminal)
```bash
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 load.py              # Windows: python load.py
```
Open http://localhost:5000 in the browser.

## Run in VS Code
1. `File > Open Folder…` and pick this folder.
2. Terminal: create/activate the venv and `pip install -r requirements.txt` (see above).
3. Select the venv interpreter (`Ctrl+Shift+P` > *Python: Select Interpreter*) and press ▶ on `load.py`, or run it from the terminal.

> In the record `index.html` referenced `demo.js` while the file was `script.js`; here it is consistently `script.js`.

## Folder structure
```
load.py
templates/index.html
static/style.css
static/script.js
```
## Expected output
Click the button: *Hello MVSR,Javascript loaded* appears.
