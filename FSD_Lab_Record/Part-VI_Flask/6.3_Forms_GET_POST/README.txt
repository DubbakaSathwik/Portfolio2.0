==========================================================
6.3 Handling forms through HTML methods
==========================================================
AIM: Create a form that reverses a string using GET and POST.

REQUIREMENTS: Python 3 + pip.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 strform.py

Then open this in the browser:  http://localhost:5000

--- If Flask is ALREADY installed on the laptop, skip the venv: ---
python3 strform.py

EXPECTED OUTPUT
Browser (localhost:5000): form "A Flask Example to Demonstrate GET,POST Methods".
Type hello and click Reverse ->  Reverse of a given String hello=olleh
Terminal prints:  get invoked  (page load)   and   post invoked  (after submit)
