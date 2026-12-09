==========================================================
3.2 CRUD operations using MongoDB Compass  (GUI - no code)
==========================================================
AIM: Run MongoDB Compass and perform simple CRUD operations.

STEP 1 - START THE MONGODB SERVER (terminal)
sudo service mongod start

STEP 2 - OPEN COMPASS AND CONNECT
   Open MongoDB Compass > "Add new connection"
   Connection string:   mongodb://localhost:27017
   Click "Save & Connect".

STEP 3 - CRUD OPERATIONS
a) Create collection : click the "+" beside "test", name it   book   , click "Create Collection".
b) Insert documents  : "Add Data" > "Insert Document", type
      { "_id": 123, "title": "Node JS", "price": 500 }
   click "Insert". Repeat for a few more, e.g.
      { "_id": 124, "title": "React JS", "price": 600 }
      { "_id": 125, "title": "MongoDB", "price": 400 }
c) Read all          : click "Find" (empty filter).
   Read one          : type   { "_id": 123 }   in the filter box and click "Find".
d) Update            : hover over a document > click the pencil icon > change price (e.g. 700) > click "Update".
e) Delete            : hover over a document > click the trash icon > click "Delete".

EXPECTED OUTPUT
   After (b) the "book" collection lists the inserted documents.
   After (c) the filter shows only the document with _id 123.
   After (d) the price shows the new value.
   After (e) the deleted document is gone from the list.

(Same checks in the shell:   mongosh   then   use test   then   db.book.find()   )
