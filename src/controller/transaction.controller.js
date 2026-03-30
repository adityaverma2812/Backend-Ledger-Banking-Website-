const transactionModel = require("../model/transaction.model")
const ledgerModel = require("../model/ledger.model")
const accountModel = require("../model/account.model")
const emailService = require("../services/email.service")
const mongoose = require("mongoose")


/*
    Create a new transaction
    * the 10 step transfer flow:--
    1.Validate request 
    2.Validate idempotency key
    3.check account status
    4.Derive sender balance from ledger entries
    5.Create transaction with PENDING status
    6.Create ledger entry for sender with DEBIT type
    7.Create ledger entry for receiver with CREDIT type
    8.Mark transaction as COMPLETED
    9.Commit MongoDB session
    10.Send email notification to both sender and receiver


*/ 

async function createTransaction(req,res){

    // validate Request

    const {fromAccount,toAccount,amount,idempotencyKey} = req.body

    if(!fromAccount || !toAccount || !amount || !idempotencyKey){
        return res.status(400).json({
            message:"FromAccount, toAccount, amount and idempotencyKey are required fields"
        })
    }

    const fromUserAccount = await accountModel.findOne({_id:fromAccount,
    })

    const toUserAccount = await accountModel.findOne({_id:toAccount,
    })

        if(!fromUserAccount || !toUserAccount){
            return res.status(400).json({

                message:"Invalid fromAccount or toAccount"
            })
        }

        // Validate idempotency key

        const isTransactionAlreadyExists = await transactionModel.findOne({
            idempotencyKey:idempotencyKey
        })

        if(isTransactionAlreadyExists){
           if(isTransactionAlreadyExists.status === "COMPLETED"){
            return res.status(200).json({
                message:"Transaction already processed",
                transaction:isTransactionAlreadyExists
            })
           } 
         

         if(isTransactionAlreadyExists.status === "PENDING"){
            return res.status(200).json({
                message:"Transaction is still processing",
                transaction:isTransactionAlreadyExists
            })
         }

         if(isTransactionAlreadyExists.status === "FAILED"){
            return res.status(500).json({
                message:"Transaction failed in previous attempt",
                transaction:isTransactionAlreadyExists
            })
         }

         if(isTransactionAlreadyExists.status === "REVERSED"){
            return res.status(500).json({
                message:"Transaction was reversed in previous attempt",
                transaction:isTransactionAlreadyExists
            })
         } 
       }

       // 3. Check account status

         if(fromUserAccount.status !== "ACTIVE" || toUserAccount.status !== "ACTIVE"){
            return res.status(400).json({
                message:"Both fromAccount and toAccount must be ACTIVE to process the transaction"
            })
         }

         // 4. Derive sender balance from ledger entries

            const balance = await fromUserAccount.getBalance()

            if(balance < amount){
                return res.status(400).json({
                    message:"Insufficient balance in fromAccount"
                })
            }

            let transaction;
     try{
            // 5.Create transaction with PENDING status

            const session = await mongoose.startSession()
            session.startTransaction()

             transaction = await transactionModel.create([{
                fromAccount,
                toAccount,
                amount,
                idempotencyKey,
                status:"PENDING"
            }],{session} )[0]

            const debitLedgerEntry = await ledgerModel.create([{
                account:fromAccount,
                type:"DEBIT",
                amount:amount,
                transaction:transaction._id
            }],{session})

            await (() => {
                return new Promise((resolve) => setTimeout(resolve, 100*1000))
            })()

            const creditLedgerEntry = await ledgerModel.create([{
                account:toAccount,
                type:"CREDIT",
                amount:amount,
                transaction:transaction._id
            }],{session})

            transaction.status = "COMPLETED"
            await transaction.save({session})

            await session.commitTransaction()
            session.endSession()
        }
        catch(error){
            
            return res.status(400).json({
                message:"Transaction Pending due to some issue, please try again later",
                error:error.message
            })
        }

                // 10.Send email notification to both sender and receiver

                await emailService.sendTransactionEmail(req.user.email,req.user.name,amount,toAccount)

                return res.status(201).json({
                    message:"Transaction completed successfully",
                    transaction
                })
                
           
            emailService.sendEmail({
                to:fromUserAccount.user.email,
                subject:"Transaction Alert: Amount Debited",
                text:`An amount of ${amount} has been debited from your account ${fromAccount} and credited to account ${toAccount}. Transaction ID: ${transaction._id}`
            })

            emailService.sendEmail({
                to:toUserAccount.user.email,
                subject:"Transaction Alert: Amount Credited",
                text:`An amount of ${amount} has been credited to your account ${toAccount} and debited from account ${fromAccount}. Transaction ID: ${transaction._id}`
            })


}




async function createInitialFundsTransaction(req,res){

    const{toAccount,amount,idempotencyKey} = req.body;

    if(!toAccount || !amount || !idempotencyKey){
        return res.status(400).json({
            message:"toAccount, amount and idempotencyKey are required fields"
        })
    }

    const toUserAccount = await accountModel.findOne({
        _id:toAccount,
    })

        if(!toUserAccount){
            return res.status(400).json({
                message:"Invalid toAccount"
            })
        }
        
        const fromUserAccount = await accountModel.findOne({
           // systemUser:true,
            user:req.user._id
        })

        if(!fromUserAccount){
            return res.status(400).json({
                message:"System account not found for the user"
            })
        }

        const session = await mongoose.startSession()
        session.startTransaction()

        const transaction = new transactionModel({
            fromAccount:fromUserAccount._id,
            toAccount:toUserAccount._id,
            amount,
            idempotencyKey,
            status:"PENDING"
        })

        const debitLedgerEntry = await ledgerModel.create([{
            account:fromUserAccount._id,
            type:"DEBIT",
            amount:amount,
            transaction:transaction._id
        }],{session})

        const creditLedgerEntry = await ledgerModel.create([{
            account:toUserAccount._id,
            type:"CREDIT",
            amount:amount,
            transaction:transaction._id
        }],{session})

        transaction.status = "COMPLETED"
        await transaction.save({session})

        await session.commitTransaction()
        session.endSession()

        return res.status(201).json({
            message:"Initial funds transaction completed successfully",
            transaction
        })
}




module.exports = {
    createTransaction,
    createInitialFundsTransaction
}