==========================================================
4.2 Fetching and displaying Student records
==========================================================
AIM: Fetch and display student records from MongoDB.

REQUIREMENTS: Node.js + npm and MongoDB server (mongod) running.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - START MONGODB (skip if already running)
sudo service mongod start
mongosh
   (inside mongosh you can type:  use test   then   db.student.find()  or  db.emp.find()  to check data;  exit  to leave)

STEP 3 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
npm install
node StudentFetch.js

NOTES
Run experiment 4.1 first so the student collection has data.

EXPECTED OUTPUT
Mongodb connection success...
[
  { _id: 1, name: 'smith', marks: 70, branch: 'CSE', city: 'Hyd' },
  { _id: 2, name: 'john', marks: 80, branch: 'CSIT', city: 'Delhi' }
]
Number of records fetched=2
