// Run inside mongosh:  load("employee_crud.js")
// or copy the commands one by one.
use("test");
db.createCollection("employee");
db.employee.insertOne({"_id":123,"ename":"John","salary":5000,"age":35,"gender":"male"});
db.employee.insertMany([{"_id":124,"ename":"Mary","salary":7000,"age":45,"gender":"female"},{"_id":125,"ename":"Angel","salary":2000,"age":20,"gender":"female"}]);
print("--- all documents ---");   printjson(db.employee.find().toArray());
print("--- _id 123 ---");         printjson(db.employee.find({"_id":123}).toArray());
db.employee.updateOne({"ename":"John"},{$set:{"salary":15000}});
db.employee.updateMany({"age":{$gt:20}},{$set:{"salary":20000}});
print("--- after update ---");    printjson(db.employee.find().toArray());
db.employee.deleteOne({"_id":125});
print("--- after deleteOne ---"); printjson(db.employee.find().toArray());
db.employee.deleteMany({});
print("--- after deleteMany ---"); printjson(db.employee.find().toArray());
