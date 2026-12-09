==========================================================
4.3 Updating Student records
==========================================================
AIM: Update student records in MongoDB from Node JS.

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
node StudentUpdate.js

NOTES
Example: search key name, search value smith, update key marks, updated value 90. Search values are strings (as in the record), so use text fields for the search.

EXPECTED OUTPUT
Mongodb connection success...
Enter search key:name
Enter search value:smith
Enter update key:marks
Enter updated value:90
Record(s) updated

Check in mongosh:  db.student.find()   (smith now has marks: 90)
