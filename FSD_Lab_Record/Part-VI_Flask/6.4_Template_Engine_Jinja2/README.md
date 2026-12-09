# 6.4 Template engine: Jinja2

**AIM:** Demonstrate the Jinja2 template engine in Flask.

## Prerequisites
Python 3.9+ and pip.

## Run on Linux (terminal)
```bash
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 tablerender.py              # Windows: python tablerender.py
```
Open http://localhost:5001 in the browser.

## Run in VS Code
1. `File > Open Folder…` and pick this folder.
2. Terminal: create/activate the venv and `pip install -r requirements.txt` (see above).
3. Select the venv interpreter (`Ctrl+Shift+P` > *Python: Select Interpreter*) and press ▶ on `tablerender.py`, or run it from the terminal.

## Folder structure
```
tablerender.py
templates/tabledict.html
```
## Expected output
A table listing every key/value of the employee dictionary.
