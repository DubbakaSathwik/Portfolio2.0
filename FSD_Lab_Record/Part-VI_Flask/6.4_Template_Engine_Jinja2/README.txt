==========================================================
6.4 Template engine: Jinja2
==========================================================
AIM: Demonstrate the Jinja2 template engine in Flask.

REQUIREMENTS: Python 3 + pip.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 tablerender.py

Then open this in the browser:  http://localhost:5001

--- If Flask is ALREADY installed on the laptop, skip the venv: ---
python3 tablerender.py

NOTES
Folder structure

tablerender.py
templates/tabledict.html

EXPECTED OUTPUT
Browser (localhost:5001): table with columns Employee Field / Employee Value
  name John | age 60 | job Manager | address Hyd | salary 2000
