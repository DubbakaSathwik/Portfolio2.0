==========================================================
7.1 Inserting employee records in MongoDB using Flask
==========================================================
AIM: Connect to MongoDB and insert a few employee records (test.emp).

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
python3 dbinsert.py

Then open this in the browser:  http://localhost:5000

--- If Flask and pymongo are ALREADY installed on the laptop, skip the venv: ---
python3 dbinsert.py

NOTES
Small change from the record: the conn.close() in finally was removed, because it closed the shared connection after the first request.

EXPECTED OUTPUT
Browser (localhost:5000):
  {"message":" 3 Records inserted..check in mongodb."}

Check in mongosh:  use test   then   db.emp.find()
NOTE: refreshing the page again shows a duplicate key error - the ids already exist. That is normal.
