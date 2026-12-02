'use strict';
const money = 'NZ$115.00';
const record = (lane, system, badge, title, text, facts, action = 'Next step', gate = false) =>
  ({lane, system, badge, title, text, facts, action, gate});
const email = record(0,'OUTLOOK','Received','A supplier sends an invoice','The intake job sees a new message in the invoice mailbox.',[['From','Example Workshop'],['Subject','Invoice SAMPLE-042'],['Original attachment','SAMPLE-042.pdf']],'Extract attachment');
const intake = record(0,'PYTHON + SQLITE','Automatic','Extract and fingerprint the PDF','The intake job records the receipt and fingerprints the attachment before creating a board item.',[['Files extracted','1 PDF'],['Fingerprint','New file'],['Receipt records','1']]);
const extraction = record(1,'LLM EXTRACTION','Simulated','Read the invoice fields','The demo replays extracted fields. The original PDF stays with the record so a reviewer can check the source.',[['Supplier','Example Workshop'],['Invoice','SAMPLE-042'],['Date','02 Dec 2026'],['Total incl. GST',money]]);
const board = record(1,'MONDAY.COM','Uploaded','Create a row and attach the original','The board item brings the extracted fields and original PDF together for the project team.',[['Invoice rows','1'],['Original PDF','Attached'],['Review','Pending']]);
const duplicate = record(1,'OUTLOOK + SQLITE','Duplicate skipped','Two receipts, one invoice row','The second email uses a different filename. The bytes match, so it is logged without adding another row.',[['Receipt records','2'],['Matching fingerprints','1'],['Invoice rows','1']]);
const project = record(2,'PROJECT TEAM','Human review','Check the invoice against the job','Review the source PDF against the supplier, work and agreed amount before passing it to Finance.',[['Original PDF','Available for review'],['Invoice','SAMPLE-042'],['Total incl. GST',money]],'Confirm project review',true);
const finance = record(2,'FINANCE','Approval to sync','Release the reviewed row','Finance confirms which entity the draft belongs to and checks the supplier, number and total. Release authorizes a draft, not payment.',[['Paying entity','Example Property Co'],['Supplier','Example Workshop'],['Total incl. GST',money]],'Release to Xero',true);
const validate = record(3,'MAKE','Validated','Check the accounting destination','Make validates the reviewed row, resolves the target entity and checks the invoice identity before a write.',[['Target','Example Property Co'],['Supplier / invoice','Example Workshop / SAMPLE-042'],['Draft permission','Released by Finance']]);
const revision = record(3,'MAKE · ACCOUNTING CHECK','Needs review','Same number, different invoice','The accounting check finds a conflicting version for this supplier and invoice number. Stop and review both copies; do not overwrite or create a second bill.',[['Existing version','NZ$115.00'],['Revised version','NZ$138.00'],['New drafts created','0'],['Outcome','Held for human review']]);
const create = record(3,'XERO','Draft saved','Create a draft bill','The integration uses the reviewed invoice fields to create a draft. The source PDF is then attached.',[['Draft reference','DEMO-001'],['Total incl. GST',money],['Draft bills','1']]);
const timeout = record(3,'XERO · RESPONSE LOST','Needs recovery','The draft exists. The reply didn’t arrive.','The browser simulation shows both sides: Xero saved a draft, but the integration has no confirmation. Don’t send a second create request.',[['Xero (simulated)','1 existing draft'],['Integration','Outcome not confirmed'],['Board','Not marked done']],'Recover existing draft',true);
const recover = record(3,'MAKE · RECOVERY','Found existing draft','Reconcile before writing anything again','In this demo the reference uniquely matches the draft, so recovery resumes from it. If there is no unique match, the item must stay in review.',[['Recovered reference','DEMO-001'],['Draft bills','1'],['Duplicate bills','0']]);
const verify = record(3,'XERO','Verified','Read the draft and original PDF back','Check the draft identity and amount, then compare the stored attachment with the original. Recovery attaches the PDF if it was never attached.',[['Bill identity and amount','Match'],['Original PDF','Verified'],['Draft bills','1']]);
const done = record(3,'MONDAY.COM','Sync complete','Write the verified result back','The board gets the link to the existing Xero draft and the sync status. Approval, payment and reconciliation remain separate.',[['Board','Done'],['Xero','1 verified draft'],['Duplicate bills','0'],['Payment','Not performed by this workflow']]);
const paths = {
  normal:[email,intake,extraction,board,project,finance,validate,create,verify,done],
  duplicate:[email,intake,extraction,board,duplicate,project,finance,validate,create,verify,done],
  revision:[email,intake,extraction,board,project,finance,validate,revision],
  timeout:[email,intake,extraction,board,project,finance,validate,timeout,recover,verify,done]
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
