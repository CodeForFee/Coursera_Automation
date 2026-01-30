(function(){const m="https://www.coursera.org/api/",O={q:"slug",includes:"modules,lessons,passableItemGroups,passableItemGroupChoices,passableLessonElements,items,tracks,gradePolicy,gradingParameters,embeddedContentMapping",fields:"moduleIds,onDemandCourseMaterialModules.v1(name,slug,description,timeCommitment,lessonIds,optional,learningObjectives),onDemandCourseMaterialLessons.v1(name,slug,timeCommitment,elementIds,optional,trackId),onDemandCourseMaterialPassableItemGroups.v1(requiredPassedCount,passableItemGroupChoiceIds,trackId),onDemandCourseMaterialPassableItemGroupChoices.v1(name,description,itemIds),onDemandCourseMaterialPassableLessonElements.v1(gradingWeight,isRequiredForPassing),onDemandCourseMaterialItems.v2(name,originalName,slug,timeCommitment,contentSummary,isLocked,lockableByItem,itemLockedReasonCode,trackId,lockedStatus,itemLockSummary,customDisplayTypenameOverride),onDemandCourseMaterialTracks.v1(passablesCount),onDemandGradingParameters.v1(gradedAssignmentGroups),contentAtomRelations.v1(embeddedContentSourceCourseId,subContainerId)",showLockedItems:"true"},L={includes:"video",fields:"disableSkippingForward,startMs,endMs"};function N(){const t=document.cookie.match(/CSRF3-Token=([^;]+)/);return t?t[1]:""}function f(t=!1){const e={Accept:"application/json","x-csrf3-token":N()};return t&&(e["Content-Type"]="application/json"),e}async function P(){try{const e=await(await fetch(`${m}adminUserPermissions.v1?q=my`,{method:"GET",headers:f(),credentials:"include"})).json();return console.log("[Skipera] getUserId response:",e),e.elements&&e.elements.length>0?e.elements[0].id:(e.errorCode&&console.error(`[Skipera] Error: ${e.errorCode}`),null)}catch(t){return console.error("[Skipera] Error getting user ID:",t),null}}async function x(t){var e;try{const r=new URLSearchParams({...O,slug:t});console.log("[Skipera] Fetching course info for slug:",t),console.log("[Skipera] API URL:",`${m}onDemandCourseMaterials.v2/?${r.toString()}`);const o=await fetch(`${m}onDemandCourseMaterials.v2/?${r.toString()}`,{method:"GET",headers:f(),credentials:"include"});if(console.log("[Skipera] Response status:",o.status),!o.ok){console.error("[Skipera] API request failed with status:",o.status);const s=await o.text();return console.error("[Skipera] Response text:",s),null}const n=await o.json();if(console.log("[Skipera] getCourseInfo response:",n),n.errorCode)return console.error("[Skipera] API returned error:",n.errorCode,n.message),null;if(!n.elements||n.elements.length===0)return console.error("[Skipera] Course not found - no elements in response"),console.error("[Skipera] Full response:",JSON.stringify(n,null,2)),null;const d=n.elements[0].id,i=((e=n.linked)==null?void 0:e["onDemandCourseMaterialItems.v2"])||[];return console.log("[Skipera] Course ID:",d),console.log("[Skipera] Total items:",i.length),{courseId:d,items:i}}catch(r){return console.error("[Skipera] Error getting course info:",r),null}}async function U(t,e){try{const r=new URLSearchParams(L),n=await(await fetch(`${m}onDemandLectureVideos.v1/${t}~${e}?${r.toString()}`,{method:"GET",headers:f(),credentials:"include"})).json();return!n.elements||n.elements.length===0?null:{canSkip:!n.elements[0].disableSkippingForward,trackingId:n.linked["onDemandVideos.v1"][0].id,startMs:n.elements[0].startMs,endMs:n.elements[0].endMs}}catch(r){return console.error("[Skipera] Error getting video metadata:",r),null}}async function G(t,e,r){try{return(await fetch(`${m}opencourse.v1/user/${t}/course/${e}/item/${r}/lecture/videoEvents/play?autoEnroll=false`,{method:"POST",headers:f(!0),credentials:"include",body:JSON.stringify({contentRequestBody:{}})})).status===200}catch(o){return console.error("[Skipera] Error starting video:",o),!1}}async function I(t,e,r){try{return(await fetch(`${m}opencourse.v1/user/${t}/course/${e}/item/${r}/lecture/videoEvents/ended?autoEnroll=false`,{method:"POST",headers:f(!0),credentials:"include",body:JSON.stringify({contentRequestBody:{}})})).status===200}catch(o){return console.error("[Skipera] Error ending video:",o),!1}}async function B(t,e,r,o){try{const n=await fetch(`${m}onDemandVideoProgresses.v1/${t}~${e}~${r}`,{method:"PUT",headers:f(!0),credentials:"include",body:JSON.stringify({videoProgressId:`${t}~${e}~${r}`,viewedUpTo:o+2e3})});return n.status===204||n.status===200}catch(n){return console.error("[Skipera] Error updating progress:",n),!1}}async function _(t,e,r){try{const o=await fetch(`${m}onDemandSupplementCompletions.v1`,{method:"POST",headers:f(!0),credentials:"include",body:JSON.stringify({courseId:t,itemId:e,userId:parseInt(r,10)})});return(await o.text()).includes("Completed")||o.status===200||o.status===201}catch(o){return console.error("[Skipera] Error completing reading:",o),!1}}function v(t){const e=t.match(/coursera\.org\/learn\/([^\/\?]+)/);return e?e[1]:null}function T(){const t=v(window.location.href);t&&(console.log(`[Skipera] Detected course: ${t}`),chrome.storage.local.set({currentSlug:t}))}let E=window.location.href;const z=new MutationObserver(()=>{window.location.href!==E&&(E=window.location.href,T())});z.observe(document.body,{childList:!0,subtree:!0});T();let u=!1,k=!1,c=null,p=null,a=null;chrome.runtime.onMessage.addListener((t,e,r)=>(F(t,r),!0));async function F(t,e){console.log("[Skipera Content] Received message:",t.type);try{switch(t.type){case"PING":{e({success:!0,message:"Content script active"});break}case"GET_USER_ID":{const r=await P();r?(c=r,e({success:!0,data:r})):e({success:!1,error:"Could not get user ID"});break}case"GET_COURSE_INFO":{const{slug:r}=t.payload,o=await x(r);if(o){p=o.courseId;const n=o.items.filter(s=>s.contentSummary.typeName==="lecture").length,d=o.items.filter(s=>s.contentSummary.typeName==="supplement").length,i=o.items.filter(s=>s.contentSummary.typeName==="staffGraded"||s.contentSummary.typeName==="ungradedAssignment").length;e({success:!0,data:{courseId:o.courseId,totalItems:o.items.length,videos:n,readings:d,assignments:i,items:o.items}})}else e({success:!1,error:"Could not get course info"});break}case"START_PROCESSING":{if(u){e({success:!1,error:"Already processing"});return}const{slug:r,items:o}=t.payload;M(r,o),e({success:!0,message:"Processing started"});break}case"STOP_PROCESSING":{k=!0,e({success:!0,message:"Stop requested"});break}case"GET_PROGRESS":{e({success:!0,data:{isProcessing:u}});break}default:e({success:!1,error:"Unknown message type"})}}catch(r){console.error("[Skipera Content] Error:",r),e({success:!1,error:r instanceof Error?r.message:"Unknown error"})}}async function M(t,e){u=!0,k=!1;const r=Date.now(),o={total:e.length,completed:0,failed:0,items:e.map(s=>({...s,status:"pending"}))};if(a=o,console.log(`[Skipera] 🚀 Starting to process ${e.length} items...`),b(`🚀 Bắt đầu xử lý ${e.length} items...`,"info"),!c&&(c=await P(),!c)){chrome.runtime.sendMessage({type:"ERROR",payload:"Could not authenticate. Please make sure you are logged in."}),u=!1;return}if(!p){const s=await x(t);if(!s){chrome.runtime.sendMessage({type:"ERROR",payload:"Could not get course info."}),u=!1;return}p=s.courseId}w(o);const n=5;for(let s=0;s<e.length;s+=n){if(k){console.log("[Skipera] Processing stopped by user");break}const S=Math.min(s+n,e.length),C=e.slice(s,S);console.log(`[Skipera] Processing batch ${Math.floor(s/n)+1} (${C.length} items)`),await Promise.all(C.map(async(l,R)=>{const A=s+R,y=o.items[A];y.status="processing",o.current=l.name,w(o);try{let g=!1;l.contentSummary.typeName==="lecture"?g=await q(t,l):l.contentSummary.typeName==="supplement"?g=await V(l.id):l.contentSummary.typeName==="ungradedAssignment"&&(console.log(`[Skipera] Skipping ungraded: ${l.name}`),g=!0),g?(y.status="completed",o.completed++,console.log(`[Skipera] ✓ ${l.name}`)):(y.status="failed",y.error="Failed to complete",o.failed++,console.log(`[Skipera] ✗ ${l.name}`))}catch(g){y.status="failed",y.error=g instanceof Error?g.message:"Unknown error",o.failed++}w(o)})),S<e.length&&await new Promise(l=>setTimeout(l,200))}u=!1,o.current=void 0;const i=((Date.now()-r)/1e3).toFixed(1);console.log(`[Skipera] ✓ Completed ${o.completed}/${o.total} items in ${i}s`),o.failed>0&&console.log(`[Skipera] ✗ Failed: ${o.failed}`),o.completed>0&&(b(`✓ Hoàn thành ${o.completed}/${o.total} items trong ${i}s! Đang refresh...`,"success"),setTimeout(()=>{window.location.reload()},2e3)),chrome.runtime.sendMessage({type:"PROCESSING_COMPLETE",payload:o})}async function q(t,e){if(!c||!p)return!1;const r=await U(p,e.id);if(!r)return console.error(`[Skipera] Could not get metadata for ${e.name}`),!1;if(console.log(`[Skipera] Video "${e.name}" - Can skip: ${r.canSkip}`),!c||!p)return!1;if(r.canSkip)return await I(c,t,e.id);{const o=c,n=p;if(!await G(o,t,e.id))return!1;const[i,s]=await Promise.all([B(o,n,r.trackingId,e.timeCommitment),new Promise(S=>setTimeout(S,100)).then(()=>I(o,t,e.id))]);return s}}async function V(t){return!c||!p?!1:await _(p,t,c)}function w(t){a=t,H(),chrome.runtime.sendMessage({type:"PROGRESS_UPDATE",payload:t}).catch(()=>{})}function $(){if(document.getElementById("skipera-indicator"))return;const t=document.createElement("div");t.id="skipera-indicator",t.innerHTML=`
    <div id="skipera-badge" style="
      position: fixed !important;
      bottom: 20px !important;
      right: 20px !important;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 10px 18px;
      border-radius: 25px;
      font-size: 13px;
      font-weight: 600;
      z-index: 2147483647 !important;
      box-shadow: 0 4px 20px rgba(102, 126, 234, 0.5);
      cursor: pointer;
      display: flex !important;
      align-items: center;
      gap: 10px;
      transition: all 0.3s ease;
      pointer-events: auto !important;
      visibility: visible !important;
      opacity: 1 !important;
    "
    onmouseover="this.style.transform='scale(1.05)'; this.style.boxShadow='0 6px 25px rgba(102, 126, 234, 0.6)';"
    onmouseout="this.style.transform='scale(1)'; this.style.boxShadow='0 4px 20px rgba(102, 126, 234, 0.5)';"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
      </svg>
      Skipera
    </div>
  `,document.body.appendChild(t);const e=document.getElementById("skipera-badge");e&&e.addEventListener("click",D),setTimeout(()=>{const r=document.getElementById("skipera-indicator");r&&(r.style.display="block",r.style.visibility="visible",r.style.opacity="1")},100)}function D(){const t=document.getElementById("skipera-inline-popup");t?(t.style.animation="slideOut 0.3s ease forwards",setTimeout(()=>t.remove(),300)):Y()}function Y(){const t=document.createElement("div");t.id="skipera-inline-popup";const e=a?`${a.completed}/${a.total} (${Math.round((a.completed+a.failed)/a.total*100)}%)`:"Ready";t.innerHTML=`
    <style>
      @keyframes slideIn {
        from { transform: translateY(20px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      @keyframes slideOut {
        from { transform: translateY(0); opacity: 1; }
        to { transform: translateY(20px); opacity: 0; }
      }
    </style>
    <div style="
      position: fixed !important;
      bottom: 80px !important;
      right: 20px !important;
      width: 320px;
      background: linear-gradient(180deg, #1a1a2e 0%, #16213e 100%);
      border-radius: 16px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      z-index: 2147483646 !important;
      padding: 20px;
      color: white;
      animation: slideIn 0.3s ease forwards;
      border: 1px solid rgba(255, 255, 255, 0.1);
    ">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0; font-size: 18px; font-weight: 700; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
          ⚡ Skipera
        </h3>
        <div id="skipera-close" style="cursor: pointer; font-size: 20px; opacity: 0.7; transition: opacity 0.2s;"
             onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.7'">
          ✕
        </div>
      </div>
      
      <div style="background: rgba(255, 255, 255, 0.05); padding: 12px; border-radius: 10px; margin-bottom: 12px;">
        <div style="font-size: 13px; color: #8b8b9e; margin-bottom: 4px;">Course</div>
        <div style="font-size: 14px; font-weight: 600;">${v(window.location.href)||"Not detected"}</div>
      </div>
      
      <div style="background: rgba(255, 255, 255, 0.05); padding: 12px; border-radius: 10px; margin-bottom: 16px;">
        <div style="font-size: 13px; color: #8b8b9e; margin-bottom: 4px;">Progress</div>
        <div data-progress style="font-size: 20px; font-weight: 700; color: #667eea;">${e}</div>
      </div>
      
      <button id="skipera-start-btn" style="
        width: 100%;
        padding: 12px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border: none;
        border-radius: 10px;
        color: white;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
      "
      onmouseover="this.style.transform='scale(1.02)'; this.style.boxShadow='0 6px 20px rgba(102, 126, 234, 0.4)';"
      onmouseout="this.style.transform='scale(1)'; this.style.boxShadow='none';">
        ${u?"⏹️ Stop Processing":"⚡ Start Auto-Complete"}
      </button>
      
      <div style="margin-top: 12px; text-align: center; font-size: 11px; color: #8b8b9e;">
        Click extension icon for detailed view
      </div>
    </div>
  `,document.body.appendChild(t);const r=document.getElementById("skipera-close");r&&r.addEventListener("click",()=>D());const o=document.getElementById("skipera-start-btn");o&&o.addEventListener("click",j)}async function j(){if(u)k=!0,b("⏹️ Stopping...","info"),h("⚡ Start Auto-Complete",!1);else{const t=v(window.location.href);if(!t){b("❌ No course detected","error");return}h("⏳ Processing...",!0);const e=await x(t);if(!e){b("❌ Failed to load course","error"),h("⚡ Start Auto-Complete",!1);return}const r=e.items.filter(o=>o.contentSummary.typeName==="lecture"||o.contentSummary.typeName==="supplement"||o.contentSummary.typeName==="ungradedAssignment");await M(t,r)}}function h(t,e){const r=document.getElementById("skipera-start-btn");r&&(r.textContent=t,r.disabled=e,r.style.opacity=e?"0.6":"1",r.style.cursor=e?"not-allowed":"pointer")}function H(){const t=document.querySelector("#skipera-inline-popup [data-progress]");if(t&&a){const e=Math.round((a.completed+a.failed)/a.total*100);t.textContent=`${a.completed}/${a.total} (${e}%)`,h(u?"⏹️ Stop Processing":"⚡ Start Auto-Complete",!1)}}function b(t,e="success"){const r=document.getElementById("skipera-toast");r&&r.remove();const o=document.createElement("div");o.id="skipera-toast";const d={success:{bg:"#10b981",shadow:"rgba(16, 185, 129, 0.4)"},info:{bg:"#3b82f6",shadow:"rgba(59, 130, 246, 0.4)"},error:{bg:"#ef4444",shadow:"rgba(239, 68, 68, 0.4)"}}[e];o.innerHTML=`
    <div style="
      position: fixed !important;
      top: 30px !important;
      left: 50% !important;
      transform: translateX(-50%) translateY(-100px);
      background: ${d.bg};
      color: white;
      padding: 16px 24px;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 600;
      z-index: 2147483647 !important;
      box-shadow: 0 10px 30px ${d.shadow};
      display: flex !important;
      align-items: center;
      gap: 12px;
      animation: slideDown 0.4s ease forwards;
      pointer-events: auto !important;
      visibility: visible !important;
      opacity: 1 !important;
    ">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M20 6L9 17l-5-5"/>
      </svg>
      ${t}
    </div>
  `;const i=document.createElement("style");i.textContent=`
    @keyframes slideDown {
      to { transform: translateX(-50%) translateY(0); }
    }
    @keyframes slideUp {
      from { transform: translateX(-50%) translateY(0); opacity: 1; }
      to { transform: translateX(-50%) translateY(-100px); opacity: 0; }
    }
  `,document.head.appendChild(i),document.body.appendChild(o),setTimeout(()=>{const s=o.querySelector("div");s&&(s.style.animation="slideUp 0.4s ease forwards",setTimeout(()=>o.remove(),400))},3e3)}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",$):$();console.log("[Skipera] Content script loaded");
})()
