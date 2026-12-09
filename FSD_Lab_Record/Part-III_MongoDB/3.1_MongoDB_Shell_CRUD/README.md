# 3.1 CRUD operations using MongoDB Shell

**AIM:** Run the MongoDB shell and perform simple CRUD operations.

## Prerequisites
MongoDB Server + `mongosh` installed.

## Run on Linux (terminal)
```bash
sudo service mongod start      # or: sudo systemctl start mongod
mongosh                        # connects to mongodb://localhost:27017
```
Then either type the commands from `employee_crud.js` one at a time, or run the whole script:
```bash
mongosh --file employee_crud.js
```
**Windows:** `net start MongoDB`, then open `mongosh.exe` and connect to `mongodb://localhost:27017`.

## Run in VS Code
1. `File > Open Folder…` and pick this folder.
2. Open the terminal and run `mongosh --file employee_crud.js` (make sure `mongod` is running).

## Commands covered
create collection, `insertOne`, `insertMany`, `find`, `find({_id})`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`.
