==========================================================
7.2 Fetching employee records in MongoDB using Flask
==========================================================
AIM: Connect to MongoDB and display employee records.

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
python3 dbfetch.py

Then open this in the browser:  http://localhost:5000

--- If Flask and pymongo are ALREADY installed on the laptop, skip the venv: ---
python3 dbfetch.py

NOTES
Run 7.1 first so the collection has data. Small change from the record: the cursor is created inside the route so refreshing the page works every time.

EXPECTED OUTPUT
Terminal:  Mongodb connection success
Browser (localhost:5000):  JSON list
  [{"_id":8908,"name":"shyam","salary":5000},{"_id":8909,"name":"ram","salary":6000},{"_id":8910,"name":"jayram","salary":7000}]
