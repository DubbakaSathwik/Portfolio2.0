# 4.1 Inserting a Student record

**AIM:** Insert student records into MongoDB (`test.student`) from Node JS.

## Prerequisites
Node.js 18+, npm and a running MongoDB server on `mongodb://localhost:27017`.

## Run on Linux (terminal)
Start MongoDB first (see below), then:
```bash
npm install
node StudentInsert
```

## Start MongoDB
**Ubuntu / Linux**
```bash
sudo service mongod start      # or: sudo systemctl start mongod
mongosh                        # optional: open the shell to check data
```
**Windows** (Command Prompt as Administrator)
```bash
net start MongoDB
```
Connection string used: `mongodb://localhost:27017` (database `test`).

## Run in VS Code
1. `File > Open Folder…` and pick this folder.
2. Make sure MongoDB is running.
3. In the terminal run `npm install`, then `node StudentInsert`.


## Expected output
Enter how many records and their details; check them in Compass / `mongosh` (`db.student.find()`).
