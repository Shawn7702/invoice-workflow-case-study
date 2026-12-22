'use strict';
const money = 'NZ$115.00';
const record = (lane, system, badge, title, text, facts, action = 'Next step', gate = false) =>
  ({lane, system, badge, title, text, facts, action, gate});
const email = record(0,'INBOX','Received','A supplier sends an invoice','The intake job sees a new message in the invoice mailbox.',[['From','Example Workshop'],['Subject','Invoice SAMPLE-042'],['Original attachment','SAMPLE-042.pdf']],'Extract attachment');
const intake = record(0,'PYTHON + SQLITE','Automatic','Extract and fingerprint the PDF','The intake job records the receipt and fingerprints the attachment before creating a review item.',[['Files extracted','1 PDF'],['Fingerprint','New file'],['Receipt records','1']]);
const extraction = record(1,'LLM EXTRACTION','Fields extracted','Read the invoice fields','Extract the supplier, invoice number, date and total. Keep the original PDF so a reviewer can check the source.',[['Supplier','Example Workshop'],['Invoice','SAMPLE-042'],['Date','02 Dec 2026'],['Total incl. GST',money]]);
const item = record(1,'REVIEW LIST','Added','Create a review item with the original','The review item keeps the extracted fields and the original PDF together.',[['Review items','1'],['Original PDF','Attached'],['Review','Pending']]);
const duplicate = record(1,'INBOX + SQLITE','Duplicate skipped','Two emails, one review item','The second email uses a different filename. The bytes match, so it is logged without adding another item.',[['Receipt records','2'],['Matching fingerprints','1'],['Review items','1']]);
const review = record(2,'REVIEWER','Human review','Check the invoice against the work','Compare the original PDF with the supplier, the work and the agreed amount before passing it to finance.',[['Original PDF','Available for review'],['Invoice','SAMPLE-042'],['Total incl. GST',money]],'Confirm review',true);
const finance = record(2,'FINANCE','Approval needed','Approve the reviewed invoice','Finance checks the supplier, number and total. Approval creates a draft bill, not a payment.',[['Supplier','Example Workshop'],['Invoice','SAMPLE-042'],['Total incl. GST',money]],'Approve',true);
const validate = record(3,'INTEGRATION','Validated','Check before writing anything','The integration checks the reviewed item and looks for an existing bill before it creates one.',[['Supplier / invoice','Example Workshop / SAMPLE-042'],['Existing bills','None'],['Permission','Approved by finance']]);
const revision = record(3,'INTEGRATION · CHECK','Needs review','Same number, different invoice','The check finds a conflicting version for this supplier and invoice number. Stop and review both copies; do not overwrite or create a second bill.',[['Existing version','NZ$115.00'],['Revised version','NZ$138.00'],['New drafts created','0'],['Outcome','Held for human review']]);
const create = record(3,'ACCOUNTING SOFTWARE','Draft saved','Create a draft bill','The integration uses the reviewed fields to create a draft. The original PDF is then attached.',[['Draft reference','DEMO-001'],['Total incl. GST',money],['Draft bills','1']]);
const timeout = record(3,'ACCOUNTING SOFTWARE · REPLY LOST','Needs recovery','The draft exists. The reply didn’t arrive.','The draft was saved, but the integration has no confirmation. Don’t send a second create request.',[['Accounting software','1 existing draft'],['Integration','Outcome not confirmed'],['Review item','Not marked done']],'Recover existing draft',true);
const recover = record(3,'INTEGRATION · RECOVERY','Found existing draft','Reconcile before writing anything again','The reference uniquely matches the draft, so recovery resumes from it. If there is no unique match, the item must stay in review.',[['Recovered reference','DEMO-001'],['Draft bills','1'],['Duplicate bills','0']]);
const verify = record(3,'ACCOUNTING SOFTWARE','Verified','Read the draft and original PDF back','Check the draft identity and amount, then compare the stored attachment with the original. Recovery attaches the PDF if it was never attached.',[['Bill identity and amount','Match'],['Original PDF','Verified'],['Draft bills','1']]);
const done = record(3,'REVIEW LIST','Complete','Write the verified result back','The review item gets a link to the draft and its final status. Payment and reconciliation stay separate.',[['Review item','Done'],['Accounting software','1 verified draft'],['Duplicate bills','0'],['Payment','Not performed by this workflow']]);
const paths = {
  normal:[email,intake,extraction,item,review,finance,validate,create,verify,done],
  duplicate:[email,intake,extraction,item,duplicate,review,finance,validate,create,verify,done],
  revision:[email,intake,extraction,item,review,finance,revision],
  timeout:[email,intake,extraction,item,review,finance,validate,timeout,recover,verify,done]
};
const $ = id => document.getElementById(id);
let step = 0, timer = null, playing = false;
const current = () => paths[$('scenario').value];
function stop(){clearTimeout(timer);timer=null;playing=false;}
function render(){
  const path=current(), s=path[step], last=step===path.length-1;
  $('system').textContent=s.system;
  $('status').textContent=s.badge;
  $('status').dataset.kind=s.gate || s===revision ? 'attention' : 'normal';
  $('heading').textContent=s.title;
  $('detail').textContent=s.text;
  $('facts').replaceChildren(...s.facts.map(([label,value])=>{
    const row=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;row.append(dt,dd);return row;
  }));
  [...$('lanes').children].forEach((lane,i)=>{
    if(i===s.lane)lane.setAttribute('aria-current','step');else lane.removeAttribute('aria-current');
    lane.firstElementChild.textContent = i<s.lane ? '✓' : '0'+(i+1);
  });
  $('events').replaceChildren(...path.slice(0,step+1).map(event=>{
    const item=document.createElement('li');item.textContent=event.system+' · '+event.title;return item;
  }));
  $('count').textContent='('+ (step+1) +')';
  $('action').textContent=last?'Start over':s.action;
  $('play').textContent=playing?'Pause':(s.gate?'Waiting for your action':'Play workflow');
  $('play').disabled=last || s.gate;
}
function schedule(){
  const path=current();
  if(!playing)return;
  if(step===path.length-1 || path[step].gate){stop();render();return;}
  timer=setTimeout(()=>{step++;schedule();render();},1250);
}
$('action').addEventListener('click',()=>{
  const path=current();
  if(step===path.length-1){stop();step=0;}
  else {clearTimeout(timer);step++;schedule();}
  render();
});
$('play').addEventListener('click',()=>{if(playing)stop();else {playing=true;schedule();}render();});
function reset(){stop();step=0;render();}
$('scenario').addEventListener('change',reset);
$('reset').addEventListener('click',reset);
document.addEventListener('visibilitychange',()=>{if(document.hidden && playing){stop();render();}});
render();
