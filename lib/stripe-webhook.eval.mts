// =============================================================================
// EVAL do webhook do Stripe (app/api/stripe/webhook), com Stripe e banco FALSOS.
// Rodar: npm run eval:stripe-webhook — nenhum host real é chamado (conferido no fim).
// O que protege: o fim de UMA assinatura não derruba o plano que outra sustenta.
// =============================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://falso.local',SUPABASE_SERVICE_KEY:'x',STRIPE_SECRET_KEY:'sk_test_falso',STRIPE_WEBHOOK_SECRET:'whsec_falso',
 STRIPE_PRICE_BASICO_MENSAL:'pbm',STRIPE_PRICE_PREMIUM_MENSAL:'ppm',STRIPE_PRICE_PREMIUM_ANUAL:'ppa',STRIPE_PRICE_CONEXAO_OF_MENSAL:'pcm',STRIPE_PRICE_CONEXAO_OF_ANUAL:'pca'});
let user:any, play:any[]=[], subs:any[]=[], devolvidas=new Set<string>(), bancoFalha=false, externos:string[]=[];
globalThis.fetch=(async(u:any,o:any={})=>{const url=new URL(typeof u==='string'?u:u.url);
 if(url.host!=='falso.local'){externos.push(url.host);return new Response('{}')}
 const t=url.pathname.split('/').pop();const j=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{'content-type':'application/json'}});
 if(bancoFalha)return j({message:'fora'},500);
 if(t==='play_assinaturas')return j(play);
 if((o.method||'GET')==='PATCH'){Object.assign(user,JSON.parse(o.body));return new Response(null,{status:204})}
 const um=String(new Headers(o.headers).get('accept')).includes('pgrst.object');return j(um?user:[user]);}) as any;
const {POST}=await import('@/app/api/stripe/webhook/route');const {stripe}=await import('@/lib/stripe');const {NextRequest}=await import('next/server');
(stripe.subscriptions as any).list=async(p:any)=>({data:subs.filter(s=>s.customer===p.customer&&(p.status==='all'||s.status===p.status))});
(stripe.subscriptions as any).update=async()=>{throw new Error('update inesperado')};
(stripe.invoices as any).list=async(p:any)=>({data:[{id:'in_'+p.subscription,lines:{data:[]}}]});
(stripe.invoicePayments as any).list=async(p:any)=>({data:[{payment:{payment_intent:{latest_charge:{refunded:devolvidas.has(p.invoice.slice(3))}}}}]});
const FIM=1900000000;
const S=(id:string,price:string,x:any={})=>({id,object:'subscription',customer:'cus',status:'active',created:1,metadata:{supabase_user_id:'u1'},cancel_at_period_end:false,cancel_at:null,items:{data:[{quantity:1,current_period_end:FIM,price:{id:price,recurring:{interval:price.endsWith('a')?'year':'month'}}}]},...x});
async function ev(tipo:string,obj:any){const body=JSON.stringify({id:'evt',object:'event',type:tipo,data:{object:obj}});
 const sig=stripe.webhooks.generateTestHeaderString({payload:body,secret:'whsec_falso'});
 return (await POST(new NextRequest('https://x/api',{method:'POST',body,headers:{'stripe-signature':sig}}))).status;}
let ok=0,mal=0;const eq=(a:any,b:any,m:string)=>{const i=JSON.stringify(a)===JSON.stringify(b);i?ok++:(mal++,console.log('FALHOU',m,'\n  esperado',JSON.stringify(b),'\n  veio',JSON.stringify(a)))};
const zera=(x:any={})=>{user={id:'u1',plano:'premium',plano_fonte:null,vitalicio:false,stripe_customer_id:'cus',stripe_subscription_id:'a',assinatura_cancelada:false,...x};play=[];subs=[];devolvidas.clear();bancoFalha=false;};
const v=()=>[user.plano,user.stripe_subscription_id,user.assinatura_cancelada];
const UPD='customer.subscription.updated',DEL='customer.subscription.deleted';

zera();subs=[S('a','ppm',{cancel_at:FIM})];eq(await ev(UPD,subs[0]),200,'');eq(v(),['premium','a',true],'cancelou no portal: marcado no mesmo dia, com acesso');
subs=[S('a','ppm')];await ev(UPD,subs[0]);eq(v(),['premium','a',false],'reativou');
zera();subs=[S('a','ppm',{status:'canceled'})];await ev(DEL,subs[0]);eq([user.plano,user.stripe_subscription_id],['inativo',null],'so tinha uma e acabou: inativo');
zera();subs=[S('a','ppm',{status:'past_due'})];await ev(UPD,subs[0]);eq(user.plano,'inativo','cartao recusado sem outra: inativo (como antes)');
zera({stripe_subscription_id:null});subs=[S('a','ppm',{status:'canceled'}),S('b','ppa')];await ev(DEL,subs[0]);eq([user.plano,user.plano_intervalo,user.stripe_subscription_id],['premium','anual','b'],'caso Rubens: a outra sustenta');
zera({stripe_subscription_id:'p'});subs=[S('b','pbm',{status:'canceled'}),S('p','ppm')];await ev(DEL,subs[0]);eq(v(),['premium','p',false],'basico antigo acabou, premium fica');
zera({stripe_subscription_id:'p'});subs=[S('b','pbm',{cancel_at:FIM}),S('p','ppm')];await ev(UPD,subs[0]);eq(v(),['premium','p',false],'clicou em cancelar o basico antigo: nao rebaixa');
zera({stripe_subscription_id:'p'});subs=[S('n','ppa',{status:'incomplete_expired'}),S('p','ppm')];await ev(UPD,subs[0]);eq(v(),['premium','p',false],'compra nova recusada nao derruba');
zera();subs=[S('a','pbm',{status:'canceled'}),S('b','ppa')];devolvidas.add('b');await ev(DEL,subs[0]);eq(user.plano,'inativo','devolvida nao entra no lugar');
zera({plano:'premium',plano_fonte:'play',stripe_subscription_id:'a'});play=[{plano:'premium',intervalo:'mensal',estado:'SUBSCRIPTION_STATE_ACTIVE',expira_em:'2099-01-01T00:00:00Z'}];subs=[S('a','ppm',{status:'canceled'})];await ev(DEL,subs[0]);eq([user.plano,user.plano_fonte,user.stripe_subscription_id],['premium','play',null],'assinante da Play nao cai pelo fim da antiga do site');
zera({plano_fonte:'play'});play=[{plano:'premium',intervalo:'mensal',estado:'SUBSCRIPTION_STATE_EXPIRED',expira_em:'2020-01-01T00:00:00Z'}];subs=[S('a','ppm',{status:'canceled'})];await ev(DEL,subs[0]);eq(user.plano,'inativo','Play vencida nao sustenta');
zera({vitalicio:true,stripe_subscription_id:'a'});subs=[S('a','ppm',{status:'canceled'})];await ev(DEL,subs[0]);eq([user.plano,user.vitalicio,user.stripe_subscription_id],['premium',true,null],'vitalicio intocado');
zera();subs=[S('a','ppm')];const antes=JSON.stringify(user);bancoFalha=true;eq(await ev(DEL,S('a','ppm',{status:'canceled'})),500,'banco fora: 500 pro Stripe repetir');eq(JSON.stringify(user),antes,'banco fora: nada mudou');
zera({vitalicio:true,of_conexoes_pagas:2});await ev(UPD,S('c','pcm',{cancel_at:FIM}));eq([user.plano,user.of_conexoes_pagas,user.of_assinatura_fim],['premium',1,new Date(FIM*1000).toISOString()],'conexao cancelada no portal: grava o fim (aviso) e nao mexe no plano');
await ev(UPD,S('c','pcm'));eq(user.of_assinatura_fim,null,'conexao reativada: sem aviso');
zera({plano:'inativo',assinatura_cancelada:true});subs=[S('a','ppm')];(stripe.subscriptions as any).retrieve=async()=>subs[0];
await ev('checkout.session.completed',{id:'cs',mode:'subscription',customer:'cus',subscription:'a',amount_total:0,metadata:{supabase_user_id:'u1',plano:'premium',intervalo:'mensal'}});eq(v(),['premium','a',false],'voltou a assinar');
console.log(`${ok} ok, ${mal} falhas; hosts externos:`,[...new Set(externos)]);
if (mal || externos.length) process.exit(1);
