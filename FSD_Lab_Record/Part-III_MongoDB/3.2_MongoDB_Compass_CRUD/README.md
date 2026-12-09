# 3.2 CRUD operations using MongoDB Compass

**AIM:** Run MongoDB Compass and perform simple CRUD operations (no code, GUI only).

## Prerequisites
MongoDB Server and MongoDB Compass installed.

## Start the server
**Linux:** `sudo service mongod start` (or `sudo systemctl start mongod`)
**Windows (Admin cmd):** `net start MongoDB`

## Steps in Compass
1. Open Compass > *Add new connection* > URI `mongodb://localhost:27017` > **Save & Connect**.
2. **Create collection:** click `+` beside `test`, name it `book`, click *Create Collection*.
3. **Insert:** *Add Data > Insert Document*, e.g. `{"_id":123,"title":"Node JS","price":500}` > *Insert*. Repeat for a few more.
4. **Read:** click *Find*. For one document, type `{"_id":123}` in the filter box and click *Find*.
5. **Update:** hover over a document > pencil icon > edit the value (e.g. `price`) > *Update*.
6. **Delete:** hover over a document > trash icon > *Delete*.

## Run in VS Code
Not applicable - this experiment is performed in the Compass GUI. (Optional: install the *MongoDB for VS Code* extension to do the same inside VS Code.)
