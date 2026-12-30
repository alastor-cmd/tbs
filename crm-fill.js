/* CRMFILL v2 */
(function(){
var W=null;
function fx(w,d){
  try{ if(w.Xrm&&w.Xrm.Page&&w.Xrm.Page.ui&&w.Xrm.Page.data&&w.Xrm.Page.data.entity){W=w;return w.Xrm;} }catch(e){}
  if(d>7) return null;
  for(var i=0;i<w.frames.length;i++){ try{ var r=fx(w.frames[i],d+1); if(r) return r; }catch(e){} }
  return null;
}
var X=fx(window,0)||fx(window.top,0);
if(!X){ alert('Форму CRM не знайдено.\n\nВідкрийте заявку і натисніть закладку ще раз.'); return; }

function sget(n){ try{ var a=X.Page.getAttribute(n); var v=a?a.getValue():null; return v==null?'':String(v); }catch(e){ return ''; } }
function optText(n){
  try{
    var a=X.Page.getAttribute(n); if(!a) return '';
    var v=a.getValue(), o=a.getOptions?a.getOptions():[], t='';
    (o||[]).forEach(function(x){ if(x.value===v) t=String(x.text||''); });
    return t;
  }catch(e){ return ''; }
}
function digits(s){ return String(s||'').replace(/\D/g,''); }

/* адреса для перереєстрації: без префікса, великими літерами */
var PFX=/^(?:м|с|смт|сщ|с-ще|сел|селище|село|місто|вул|вулиця|просп|проспект|пр|пр-т|бул|бульвар|б-р|пров|провулок|пл|площа|наб|набережна|ш|шосе|туп|тупик|узвіз|проїзд|мкр|мікрорайон|кв-л|квартал)(?:\.\s*|\s+)/i;
function addr(s){
  var v=String(s||'').trim();
  for(var i=0;i<2&&PFX.test(v);i++) v=v.replace(PFX,'').trim();
  return v.toUpperCase();
}

function go(raw){
raw=String(raw||'').trim();
if(!raw){ alert('Буфер обміну порожній.\n\nСпершу натисніть «Копіювати для CRM» на сторінці ПОСів.'); return; }
var D; try{ D=JSON.parse(raw); }catch(e){ alert('У буфері не дані з сайту ПОСів.\n\nНатисніть «Копіювати для CRM» у картці термінала і спробуйте ще раз.'); return; }

/* --- який тип заявки перед нами --- */
var rt=optText('prime_request_type');
var isRe=/пере.*страц/i.test(rt);
var isSb=/sbon|сбон/i.test(rt);
var MODE=isRe?(isSb?'sbon':'cash'):'pz';

var sn=String(D.sn||'').replace(/\s/g,''); if(sn.length>16) sn=sn.slice(-16);
var conn=/gprs/i.test(String(D.conn||''))?'GPRS':'ETHERNET internal';
var dhcp=/^(yes|y|так|true|1)$/i.test(String(D.dhcp||''));
var sbon=String(D.sbon||'').trim();
var two=!!sbon;

var tvbv=String(D.tvbv||'').trim();
if(!tvbv) tvbv=String(D.r2||'').replace(/^\s*ТВБВ\s*№?\s*/i,'').trim();

var PLAN=[],LOOK=[];

if(MODE==='pz'){
  PLAN=[
   ['Чек 1 — юр.назва',        'prime_data_in_bill_3',   D.r1],
   ['Чек 2 — вид торгівлі',    'prime__data_in_bill_2',  D.r2],
   ['Чек 3 — місто',           'prime_data_in_bill_1',   D.r3],
   ['Чек 4 — адреса',          'prime_data_in_bill_0',   D.r4],
   ['MerchantID_0',            'prime_merchantid',       D.mid],
   ['Номер терміналу (СН)',    'prime_terminal_sn',      sn],
   ['Час відвантаження',       'prime_transaction_time', D.time],
   ['Тип підключення',         'prime_connect',          conn],
   ['DHCP',                    'prime_dhcp_yn',          dhcp],
   ['Преавторізація',          'prime_preauth',          false],
   ['Мультімерчант',           'prime_multimerchant',    two],
   ['Кількість торговців',     'prime_count_of_sellers', two?2:''],
   ['Ел. пошта в домені',      'prime_email_in_oschaddomen', D.mail],
   ['Відправити на обробку в ДП',    'prime_send_to_processing', true],
   ['Відправити на реєстрацію в ДП', 'prime_send_to_pc',         true]
  ];
  if(two){
    PLAN.push(['MerchantID_1 (СБОН)','prime_merchantid1',sbon]);
    PLAN.push(['Особливості терміналу','prime_terminals_description','POS CASH+SBON']);
    PLAN.push(['Чек 1 — 2-й торговець','prime_data_in_bill_4',D.r1]);
    PLAN.push(['Чек 2 — 2-й торговець','prime_data_in_bill_5',D.r2]);
    PLAN.push(['Чек 3 — 2-й торговець','prime_data_in_bill_6',D.r3]);
    PLAN.push(['Чек 4 — 2-й торговець','prime_data_in_bill_7',D.r4]);
  }
  LOOK=[
   ['Модель терміналу','prime_terminals_prime_propositionid', D.model||'Ingenico Desk 2600_Renome'],
   ['ПЗ особливості',  'prime_terminal_featuresid',           two?'':(/менеджер/i.test(String(D.slot||''))?'Менеджер':'Каса')]
  ];
  if(two) LOOK.unshift(['Terminal_id_1 (СБОН)','prime_terminal_1_id',sbon]);
} else {
  /* --- перереєстрація: номер відділення = ТВБВ-останні4 ідентифікатора заявки --- */
  var cn=sget('prime_contract_number_merchaintid').replace(/\s/g,'');
  var expect=(MODE==='sbon'?sbon:String(D.tid||'')).replace(/\s/g,'');
  if(cn&&expect&&digits(cn)&&digits(expect)&&digits(cn)!==digits(expect)){
    if(!confirm('Увага: заявка на ідентифікатор '+cn+',\nа в буфері — '+expect+'.\n\nСхоже, скопійовано не той термінал.\nВсе одно заповнити?')) return;
  }
  var tail=(cn||expect).slice(-4);
  var brNum=(tvbv&&tail)?(tvbv+'-'+tail):'';
  if(!brNum) alert('Не вдалось скласти номер відділення — ТВБВ у реєстрі порожнє.\nРешту полів заповню.');

  PLAN=[
   ['Номер відділення',        'prime_client_egrpou',          brNum],
   ['Серійний номер Pos Cash', 'prime_serial_number_pos_cash', sn],
   ['Місто',                   'prime_city_pos_state_lang',    addr(D.r3)],
   ['Вулиця, будинок',         'prime_address_pos_state_lang', addr(D.r4)],
   ['Відправити на реєстрацію в ДРБ','prime_send_to_drb',      true]
  ];
  if(MODE==='cash'){
    PLAN.push(['Short Name',        'prime_short_name',               'BRANCH '+tvbv]);
    PLAN.push(['Час відвантаження', 'prime_transaction_time_pos_cash', D.time]);
    PLAN.push(['Тип підключення',   'prime_connect',                   conn]);
  }
}

function put(name,val){
  var a=null; try{ a=X.Page.getAttribute(name); }catch(e){}
  if(!a) return {ok:false,why:'поля немає на формі'};
  var t=''; try{ t=a.getAttributeType(); }catch(e){}
  try{
    if(t==='optionset'){
      var o=a.getOptions?a.getOptions():[];
      var hit=(o||[]).filter(function(x){return String(x.text||'').trim().toLowerCase()===String(val).trim().toLowerCase();})[0];
      if(!hit) return {ok:false,why:'немає варіанта «'+val+'»'};
      a.setValue(hit.value);
    } else if(t==='boolean'){
      a.setValue(val===true||/^(так|yes|y|true|1)$/i.test(String(val)));
    } else if(t==='integer'||t==='decimal'||t==='double'||t==='money'){
      var num=parseFloat(String(val).replace(',','.')); if(isNaN(num)) return {ok:false,why:'не число'};
      a.setValue(num);
    } else { a.setValue(String(val)); }
    try{ a.fireOnChange(); }catch(e){}
    return {ok:true};
  }catch(e){ return {ok:false,why:e.message}; }
}

var good=[],bad=[];
PLAN.forEach(function(p){
  if(p[2]===undefined||p[2]===null||p[2]==='') return;
  var r=put(p[1],p[2]);
  (r.ok?good:bad).push('  '+p[0]+(r.ok?'':'  ✗ '+r.why));
});
var BASE=''; try{ BASE=X.Page.context.getClientUrl(); }catch(e){}
function api(path,cb){
  if(!BASE) return cb(null);
  var x=new XMLHttpRequest();
  x.open('GET',BASE+'/api/data/v9.0/'+path,true);
  x.setRequestHeader('Accept','application/json');
  x.setRequestHeader('OData-MaxVersion','4.0');
  x.setRequestHeader('OData-Version','4.0');
  x.onreadystatechange=function(){
    if(x.readyState!==4) return;
    if(x.status>=200&&x.status<300){ try{ cb(JSON.parse(x.responseText)); }catch(e){ cb(null); } } else cb(null);
  };
  try{ x.send(); }catch(e){ cb(null); }
}
function setLookup(label,name,text,done){
  var c=null,a=null;
  try{ c=X.Page.getControl(name); a=X.Page.getAttribute(name); }catch(e){}
  if(!a||!c) return done({ok:false,why:'поля немає на формі'});
  try{ if(a.getValue()) return done({ok:true,note:' (вже було)'}); }catch(e){}
  var ets=[]; try{ ets=c.getEntityTypes()||[]; }catch(e){}
  if(!ets.length) return done({ok:false,why:'невідомий тип довідника'});
  var et=ets[0];
  api("EntityDefinitions(LogicalName='"+et+"')?$select=EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute",function(md){
    if(!md||!md.EntitySetName) return done({ok:false,why:'не вдалося прочитати довідник '+et});
    var f=md.PrimaryNameAttribute+" eq '"+String(text).replace(/'/g,"''")+"'";
    api(md.EntitySetName+'?$select='+md.PrimaryIdAttribute+','+md.PrimaryNameAttribute+'&$filter='+encodeURIComponent(f)+'&$top=3',function(res){
      var v=(res&&res.value)||[];
      if(!v.length) return done({ok:false,why:'не знайдено «'+text+'»'});
      try{
        a.setValue([{id:v[0][md.PrimaryIdAttribute],name:v[0][md.PrimaryNameAttribute],entityType:et}]);
        try{ a.fireOnChange(); }catch(e){}
        done({ok:true,note:v.length>1?' (кілька збігів, узято перший)':''});
      }catch(e){ done({ok:false,why:e.message}); }
    });
  });
}
(function next(i){
  if(i>=LOOK.length){
    if(bad.length) alert('Не заповнилось ('+bad.length+'):\n'+bad.join('\n')+
      '\n\nРешту ('+good.length+') заповнено. Заявку не збережено.');
    return;
  }
  var p=LOOK[i];
  if(!p[2]) return next(i+1);
  setLookup(p[0],p[1],p[2],function(r){
    (r.ok?good:bad).push('  '+p[0]+(r.ok?(r.note||''):'  ✗ '+r.why));
    next(i+1);
  });
})(0);
}

(function(){
  var ask=function(){ var r=prompt('Вставте дані з сайту ПОСів (Ctrl+V):',''); if(r!==null) go(r); };
  try{
    if(navigator.clipboard&&navigator.clipboard.readText){
      navigator.clipboard.readText().then(function(t){ (t&&String(t).trim())?go(t):ask(); },ask);
      return;
    }
  }catch(e){}
  ask();
})();
})();
