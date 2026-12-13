(function(){
"use strict";
/* Vetora payments migration: give every old invoice a payments array.
   Old invoices only had a single paymentMethod plus a paid amount. */
var K="vetora_sales_v5";
try{
  var raw=localStorage.getItem(K);
  if(!raw)return;
  var arr=JSON.parse(raw);
  if(!Array.isArray(arr))return;
  var changed=false;
  arr.forEach(function(s){
    if(!s||typeof s!=="object")return;
    if(Array.isArray(s.payments))return;
    var m=String(s.paymentMethod||"كاش");
    var a=Number(s.paid||0);
    s.payments=(a>0?[{method:m,amount:a}]:[]);
    changed=true;
  });
  if(changed)localStorage.setItem(K,JSON.stringify(arr));
}catch(e){}
})();
