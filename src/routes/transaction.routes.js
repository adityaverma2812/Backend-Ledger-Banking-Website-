const { Router } = require("express");
const authMiddleware = require("../middleware/auth.middleware")
const transactionController = require("../controller/transaction.controller")



const transactionRoutes = Router();

// -POST /api/transactions/
// -create a new transaction
 
//transactionRoutes.post("/",(req,res)=>{


transactionRoutes.post("/",authMiddleware.authMiddleware,transactionController.createTransaction)   


// -POST /api/transaction/system/initial-funds
// - create initial funds transaction from system user

transactionRoutes.post("/system/initial-funds",authMiddleware.authMiddleware,transactionController.createInitialFundsTransaction)


module.exports = transactionRoutes;