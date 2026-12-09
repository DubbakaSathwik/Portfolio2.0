==========================================================
3.1 CRUD operations using MongoDB SHELL
==========================================================
AIM: Run the MongoDB shell and perform simple CRUD operations.

REQUIREMENTS: MongoDB server (mongod) and mongosh (already installed on the exam laptop).

STEP 1 - START MONGODB SERVER AND SHELL (type in the VS Code terminal or any terminal)
sudo service mongod start
mongosh

   (The shell connects to mongodb://localhost:27017 and shows a  test>  prompt.)

STEP 2 - TYPE THESE COMMANDS INSIDE mongosh, ONE BY ONE   (each shows its output below it)

a) Switch to the test database
use test
   OUTPUT:  already on db test      (or:  switched to db test)

b) Create the "employee" collection
db.createCollection("employee")
   OUTPUT:  { ok: 1 }

c) Insert a single document
db.employee.insertOne({"_id":123,"ename":"John","salary":5000,"age":35,"gender":"male"});
   OUTPUT:  { acknowledged: true, insertedId: 123 }

d) Insert multiple documents
db.employee.insertMany([{"_id":124,"ename":"Mary","salary":7000,"age":45,"gender":"female"},{"_id":125,"ename":"Angel","salary":2000,"age":20,"gender":"female"}]);
   OUTPUT:  { acknowledged: true, insertedIds: { '0': 124, '1': 125 } }

e) Fetch all documents
db.employee.find();
   OUTPUT:
   [
     { _id: 123, ename: 'John', salary: 5000, age: 35, gender: 'male' },
     { _id: 124, ename: 'Mary', salary: 7000, age: 45, gender: 'female' },
     { _id: 125, ename: 'Angel', salary: 2000, age: 20, gender: 'female' }
   ]

f) Fetch a specific document
db.employee.find({"_id":123});
   OUTPUT:  [ { _id: 123, ename: 'John', salary: 5000, age: 35, gender: 'male' } ]

g) Update a specific document
db.employee.updateOne({"ename":"John"},{$set:{"salary":15000}});
   OUTPUT:
   { acknowledged: true, insertedId: null, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 }

h) Update multiple documents (age greater than 20 -> John and Mary)
db.employee.updateMany({"age":{$gt:20}},{$set:{"salary":20000}});
   OUTPUT:
   { acknowledged: true, insertedId: null, matchedCount: 2, modifiedCount: 2, upsertedCount: 0 }

i) Delete a specific document
db.employee.deleteOne({"_id":125})
   OUTPUT:  { acknowledged: true, deletedCount: 1 }

j) Delete all documents
db.employee.deleteMany({});
   OUTPUT:  { acknowledged: true, deletedCount: 2 }

k) Leave the shell
exit

SHORTCUT - run everything at once (from this folder, in a normal terminal, not inside mongosh):
mongosh --file employee_crud.js

NOTE: the exact wording of the output can differ slightly between mongosh versions.
