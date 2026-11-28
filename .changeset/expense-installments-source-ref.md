---
'@adatechnology/expense-contracts': minor
'@adatechnology/expense-module': minor
---

Conta variável com parcelas livres (`installments: [{ dueDate, amount }]`, soma = total), `sourceRef` idempotente por
empresa para conta lançada por outro módulo (migration `0001` aditiva; `Expense.sourceRef`; `findExpenseBySourceRef`) e
hooks `onOccurrenceSettled` / `onOccurrenceReopened` em `createExpenseModule`.
