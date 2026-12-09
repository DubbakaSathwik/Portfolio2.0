==========================================================
7.3 Updating employee records in MongoDB using Flask
==========================================================
AIM: Connect to MongoDB and update employee records.

REQUIREMENTS: Python 3 + pip and MongoDB server (mongod) running.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - START MONGODB (skip if already running)
sudo service mongod start
mongosh
   (inside mongosh you can type:  use test   then   db.student.find()  or  db.emp.find()  to check data;  exit  to leave)

STEP 3 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 dbupdate.py

Then open this in the browser:  http://localhost:5000

--- If Flask and pymongo are ALREADY installed on the laptop, skip the venv: ---
python3 dbupdate.py

NOTES
The script asks 4 questions in the terminal before the server starts. Example: filter key name, filter value ram, update key salary, update value 9000.
The record's file name was dbfetch.py (a typo); it is dbupdate.py here.

EXPECTED OUTPUT
Terminal asks first:
  Enter non-id filter key:name
  Enter filter value:ram
  Enter update key:salary
  Enter update value:9000
Browser (localhost:5000):  1 Records Updated..check in mongodb
