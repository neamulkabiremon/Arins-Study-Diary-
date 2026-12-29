"use client";
import {useSyncExternalStore} from "react";
const translations:Record<string,string>={Today:"আজ",Plan:"পরিকল্পনা",AI:"এআই","Frog AI":"ফ্রগ এআই",Us:"একসাথে",Together:"একসাথে",More:"আরও",Practice:"অনুশীলন",Exams:"পরীক্ষা","Exam studio":"পরীক্ষা",Review:"পর্যালোচনা",Habits:"অভ্যাস",Rewards:"পুরস্কার","Date plan":"ডেট প্ল্যান",Money:"হিসাব",Study:"পড়াশোনা",Tools:"অন্যান্য",Preferences:"পছন্দ",Plugins:"প্লাগইন",Humanizer:"হিউম্যানাইজার",Admin:"অ্যাডমিন",Tomorrow:"আগামীকাল","Plan today":"আজকের পরিকল্পনা","Plan tomorrow":"আগামীকালের পরিকল্পনা","Editable checklist":"কাজের তালিকা","Add task":"কাজ যোগ করুন","Adjust my day":"সময় বদলান","Review due cards":"কার্ড দেখুন","Retry mistakes":"ভুলগুলো আবার করি","10 min mock":"১০ মিনিটের পরীক্ষা","Your last seven days":"গত সাত দিন","Up next":"পরের কাজ","Start":"শুরু","min":"মিনিট","Done":"শেষ","Focus":"মনোযোগ","Resume":"আবার শুরু","Pause":"বিরতি"};
function subscribe(cb:()=>void){window.addEventListener("frogo-language",cb);window.addEventListener("storage",cb);return()=>{window.removeEventListener("frogo-language",cb);window.removeEventListener("storage",cb)}}
export function useStudyLanguage(){
const bn=useSyncExternalStore(subscribe,()=>localStorage.getItem("frogo-bn")==="yes",()=>false);
return {bn,t:(s:string)=>bn?(translations[s]??s):s,changeLanguage:(enabled:boolean)=>{localStorage.setItem("frogo-bn",enabled?"yes":"no");window.dispatchEvent(new Event("frogo-language"))}}
}
