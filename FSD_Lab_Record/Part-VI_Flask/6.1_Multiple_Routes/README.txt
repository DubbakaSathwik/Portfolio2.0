==========================================================
6.1 Multiple routes and page navigation
==========================================================
AIM: Create multiple routes and link pages in Flask.

REQUIREMENTS: Python 3 + pip.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 routes.py

Then open this in the browser:  http://localhost:5000

--- If Flask is ALREADY installed on the laptop, skip the venv: ---
python3 routes.py

EXPECTED OUTPUT
Browser (localhost:5000):  "Hello World.You Executed Flask" + link "Goto Page 1"
  -> "This is Page 1 Display" + link "Goto Page 2"
  -> "This is Page 2 Display" + link "Goto Main"
