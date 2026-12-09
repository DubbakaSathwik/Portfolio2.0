==========================================================
4.1 Inserting a Student record
==========================================================
AIM: Insert student records into MongoDB (test.student) from Node JS.

REQUIREMENTS: Node.js + npm and MongoDB server (mongod) running.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - START MONGODB (skip if already running)
sudo service mongod start
mongosh
   (inside mongosh you can type:  use test   then   db.student.find()  or  db.emp.find()  to check data;  exit  to leave)

Optional (record step): inside mongosh create the collection first:
use test
db.createCollection("student")

STEP 3 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
npm install
node StudentInsert.js

EXPECTED OUTPUT
Mongodb connection success...
How many records you want to insert?2
Enter details of 0 record:
=====
enter id:1
enter name:smith
enter marks:70
enter branch:CSE
enter city:Hyd
Enter details of 1 record:
=====
enter id:2
enter name:john
enter marks:80
enter branch:CSIT
enter city:Delhi
2 records inserted

Check in mongosh:  use test   then   db.student.find()
