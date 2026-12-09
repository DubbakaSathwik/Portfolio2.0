# 7.3 Updating employee records in MongoDB using Flask

**AIM:** Connect to MongoDB and update employee records.

## Prerequisites
Python 3.9+, pip and a running MongoDB server on `localhost:27017`.

## Run on Linux (terminal)
Start MongoDB first (see below), then:
```bash
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 dbupdate.py              # Windows: python dbupdate.py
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
3. Terminal: create/activate the venv and `pip install -r requirements.txt`, then run `python3 dbupdate.py`.

> The script asks 4 questions in the terminal **before** the server starts. Example: filter key `name`, filter value `ram`, update key `salary`, update value `9000`.
> The record's file name was `dbfetch.py` (a typo); it is `dbupdate.py` here.
## Expected output
After answering the 4 prompts in the terminal, open the URL: `N Records Updated..check in mongodb`.
