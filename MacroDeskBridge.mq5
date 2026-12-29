#property strict
#property version "1.10"
#property description "MacroDesk - observador local. Sin ordenes, red ni DLL."
input int DaysHistory=0;
input int PollSeconds=10;
long lastLogin=0;
string lastServer="";
datetime scanned=0;
bool dirty=true;
string key(string v){
 StringReplace(v,"\t"," "); StringReplace(v,"\n"," "); StringReplace(v,"\r"," ");
 return v;
}
void OnTradeTransaction(const MqlTradeTransaction &tx,const MqlTradeRequest &req,const MqlTradeResult &res){dirty=true;}
int OnInit(){
 if(DaysHistory<0 || DaysHistory>3650 || PollSeconds<3)return INIT_PARAMETERS_INCORRECT;
 if(!EventSetTimer(2))return INIT_FAILED;
 Print("MacroDesk: ",TerminalInfoString(TERMINAL_COMMONDATA_PATH),"\\Files\\MacroDesk");
 return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTimer(){
 if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
 long login=AccountInfoInteger(ACCOUNT_LOGIN);
 string server=AccountInfoString(ACCOUNT_SERVER);
 if(login<=0||server=="")return;
 datetime now=TimeTradeServer();
 if(now<=0)return;
 if(login!=lastLogin||server!=lastServer){scanned=0;dirty=true;}
 if(!dirty && now>=scanned && now-scanned<PollSeconds)return;
 string safe="";
 for(int j=0;j<StringLen(server);j++){
  string c=StringSubstr(server,j,1);
  safe+=StringFind("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_",c)>=0?c:"_";
 }
 string path="MacroDesk\\MD_"+safe+"_"+IntegerToString(login)+".tsv";
 string tmp=path+"."+IntegerToString(ChartID())+".part";
 int f=FileOpen(tmp,FILE_WRITE|FILE_CSV|FILE_COMMON|FILE_ANSI,'\t',CP_UTF8);
 if(f==INVALID_HANDLE){Print("MacroDesk: FileOpen ",GetLastError());return;}
 int offset=(int)MathRound((double)(now-TimeGMT())/900.0)*15;
 FileWrite(f,"MD1",key(server),login,AccountInfoString(ACCOUNT_CURRENCY),AccountInfoDouble(ACCOUNT_BALANCE),AccountInfoDouble(ACCOUNT_EQUITY),AccountInfoDouble(ACCOUNT_MARGIN_FREE),(long)TimeGMT(),offset,AccountInfoInteger(ACCOUNT_TRADE_MODE));
 int count=0;
 if(!HistorySelect(DaysHistory==0 ? (datetime)0 : (datetime)(now-(long)DaysHistory*86400),now+60)){FileClose(f);return;}
 for(int i=0;i<HistoryDealsTotal();i++){
  ulong t=HistoryDealGetTicket(i);
  if(t==0){FileClose(f);return;}
  long type=HistoryDealGetInteger(t,DEAL_TYPE);
  if(type!=DEAL_TYPE_BUY && type!=DEAL_TYPE_SELL)continue;
  FileWrite(f,"D",t,HistoryDealGetInteger(t,DEAL_POSITION_ID),HistoryDealGetInteger(t,DEAL_TIME_MSC),key(HistoryDealGetString(t,DEAL_SYMBOL)),type,HistoryDealGetInteger(t,DEAL_ENTRY),HistoryDealGetDouble(t,DEAL_VOLUME),HistoryDealGetDouble(t,DEAL_PRICE),HistoryDealGetDouble(t,DEAL_SL),HistoryDealGetDouble(t,DEAL_TP),HistoryDealGetDouble(t,DEAL_PROFIT),HistoryDealGetDouble(t,DEAL_COMMISSION),HistoryDealGetDouble(t,DEAL_SWAP),HistoryDealGetDouble(t,DEAL_FEE),EnumToString((ENUM_DEAL_REASON)HistoryDealGetInteger(t,DEAL_REASON)));
  count++;
 }
 for(int i=0;i<PositionsTotal();i++){
  ulong ticket=PositionGetTicket(i);
  if(ticket==0){FileClose(f);return;}
  string sym=PositionGetString(POSITION_SYMBOL);
  double sl=PositionGetDouble(POSITION_SL),price=PositionGetDouble(POSITION_PRICE_OPEN),vol=PositionGetDouble(POSITION_VOLUME),risk=0;
  bool buy=PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY;
  if(sl>0 && !OrderCalcProfit(buy?ORDER_TYPE_BUY:ORDER_TYPE_SELL,sym,vol,price,sl,risk))risk=0;
  FileWrite(f,"P",PositionGetInteger(POSITION_IDENTIFIER),key(sym),vol,price,sl,PositionGetDouble(POSITION_TP),PositionGetDouble(POSITION_PROFIT),MathMax(0,-risk),PositionGetDouble(POSITION_PRICE_CURRENT));
  count++;
 }
 FileWrite(f,"END",count);
 FileClose(f);
 if(login!=AccountInfoInteger(ACCOUNT_LOGIN)||server!=AccountInfoString(ACCOUNT_SERVER))return;
 if(!FileMove(tmp,FILE_COMMON,path,FILE_COMMON|FILE_REWRITE)){Print("MacroDesk: FileMove ",GetLastError());return;}
 if(login!=lastLogin||server!=lastServer)Print("MacroDesk: ",path);
 lastLogin=login;lastServer=server;scanned=now;dirty=false;
}
