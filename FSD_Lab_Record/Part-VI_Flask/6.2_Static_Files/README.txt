==========================================================
6.2 Loading static files (HTML, CSS, JavaScript)
==========================================================
AIM: Load HTML, CSS and JavaScript files into Flask.

REQUIREMENTS: Python 3 + pip.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 load.py

Then open this in the browser:  http://localhost:5000

--- If Flask is ALREADY installed on the laptop, skip the venv: ---
python3 load.py

NOTES
In the record index.html referenced demo.js while the file was script.js; here it is consistently script.js.

Folder structure

load.py
templates/index.html
static/style.css
static/script.js

EXPECTED OUTPUT
Browser (localhost:5000): brown box with heading "Example of Static Files Loading" and a Click button.
After clicking the button, blue italic text appears:  Hello MVSR,Javascript loaded
