# 4.2 Fetching and displaying Student records

**AIM:** Fetch and display student records from MongoDB.

## Prerequisites
Node.js 18+, npm and a running MongoDB server on `mongodb://localhost:27017`.

## Run on Linux (terminal)
Start MongoDB first (see below), then:
```bash
npm install
node StudentFetch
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
3. In the terminal run `npm install`, then `node StudentFetch`.

> Run experiment 4.1 first so the `student` collection has data.
## Expected output
All student documents and the number fetched.
