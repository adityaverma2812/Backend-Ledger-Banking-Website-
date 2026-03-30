const express = require('express');
const authMiddleware = require("../middleware/auth.middleware")
const accountController = require("../controller/account.controller")



const router = express.Router();

/*
    -post/api/accounts
    -create a new account
    -protected Route
    */

router.post("/",authMiddleware.authMiddleware,accountController.creatAccountController)


/* 
* -GET /api/accounts/
* -GET all accounts of the logged-in user
* -Protected Route
*/

router.get("/",authMiddleware.authMiddleware,accountController.getUserAccountsController);


/*
-Addition account routes can be added here
- Get  /api/accounts/balance/:accountId

*/

router.get("/balance/:accountId",authMiddleware.authMiddleware,accountController.getAccountBalanceController)

module.exports = router