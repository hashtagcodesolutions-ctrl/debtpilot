export type Scenario="conservative"|"expected"|"optimistic";
export type Mode="conservative"|"balanced"|"accelerated"|"deadline"|"recovery";
export type Strategy="adaptive"|"avalanche"|"snowball"|"manual";
export type Loan={id:string;name:string;type:string;original:string;principal:string;interest:string;fees:string;method:"none"|"monthly"|"daily"|"flat"|"unknown";rate:string;rateChanges?:{date:string;rate:string}[];anchor:string;minimum:string;due:string;deadline:string;priority:number;reason:string;lateFee:string;earlyFee:string;partial:boolean;quote:string;quoteDate:string;archived?:boolean};
export type Scheduled={id:string;name:string;kind:"salary"|"confirmed"|"uncertain"|"essential"|"flexible";amount:string;date:string;repeat:boolean;category:string;canceled?:boolean;payrollRule?:"date"|"month-end"|"last-weekday"};
export type Entry={id:string;date:string;kind:"income"|"expense"|"payment"|"interest"|"fee"|"reversal";name:string;amount:string;loanId?:string;scheduledId?:string;scheduledDate?:string;reversalOf?:string;category?:string;spendType?:"flexible"|"essential"};
export type Data={version:1;baseDate:string;opening:string;floor:string;buffer:string;reserveDays:number;loans:Loan[];scheduled:Scheduled[];entries:Entry[];sample:boolean;savingsGoal?:string;learning?:boolean};
export type Settings={goal:number;custom:string;mode:Mode;strategy:Strategy;scenario:Scenario;salaryDelay:number;projectDelay:number;reduceFlex:number;extraShock:string;approveCuts:boolean;approveProject?:boolean;extraTodayLimit?:string;adaptiveDailyFlex?:string};
