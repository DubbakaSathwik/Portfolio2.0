# 4.3 Updating Student records

**AIM:** Update student records in MongoDB from Node JS.

## Prerequisites
Node.js 18+, npm and a running MongoDB server on `mongodb://localhost:27017`.

## Run on Linux (terminal)
Start MongoDB first (see below), then:
```bash
npm install
node StudentUpdate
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
3. In the terminal run `npm install`, then `node StudentUpdate`.

> Example: search key `name`, search value `smith`, update key `marks`, updated value `90`. Search values are strings (as in the record), so use text fields for the search.
## Expected output
`Record(s) updated`; verify in Compass / `mongosh`.
