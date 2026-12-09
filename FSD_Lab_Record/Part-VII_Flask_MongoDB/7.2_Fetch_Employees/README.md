# 7.2 Fetching employee records in MongoDB using Flask

**AIM:** Connect to MongoDB and display employee records.

## Prerequisites
Python 3.9+, pip and a running MongoDB server on `localhost:27017`.

## Run on Linux (terminal)
Start MongoDB first (see below), then:
```bash
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 dbfetch.py              # Windows: python dbfetch.py
```
Open http://localhost:5000 in the browser.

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
3. Terminal: create/activate the venv and `pip install -r requirements.txt`, then run `python3 dbfetch.py`.

> Run 7.1 first so the collection has data. Small change from the record: the cursor is created inside the route so refreshing the page works every time.
## Expected output
JSON list of all documents in `test.emp`.
