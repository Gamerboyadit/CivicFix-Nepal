import {auth,db,storage} from "../shared/firebase.js";
import {createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {collection,query,where,getDocs,serverTimestamp,doc,deleteDoc} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {ref,uploadBytes,getDownloadURL} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
import {submitLimited,waitMessage} from "../shared/guard.js";
let mine=[];
const $=id=>document.getElementById(id);let user=null,point=null,marker=null;
const map=L.map("map").setView([27.7,83.448],13);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap"}).addTo(map);
// Province → district → local-level dependent selectors.
let localLevelsByDistrict = new Map();
let districtsByProvince = new Map();
const provinces = [
{id:"koshi",en:"Koshi Province",ne:"कोशी प्रदेश",districts:["Bhojpur","Dhankuta","Ilam","Jhapa","Khotang","Morang","Okhaldhunga","Pachthar","Sankhuwasabha","Solukhumbu","Sunsari","Taplejung","Terhathum","Udayapur"]},
{id:"madhesh",en:"Madhesh Province",ne:"मधेश प्रदेश",districts:["Bara","Dhanusha","Mahottari","Parsa","Rautahat","Saptari","Sarlahi","Siraha"]},
{id:"bagmati",en:"Bagmati Province",ne:"बागमती प्रदेश",districts:["Bhaktapur","Chitwan","Dhading","Dolakha","Kathmandu","Kavrepalanchok","Lalitpur","Makwanpur","Nuwakot","Ramechhap","Rasuwa","Sindhuli","Sindhupalchok"]},
{id:"gandaki",en:"Gandaki Province",ne:"गण्डकी प्रदेश",districts:["Baglung","Gorkha","Kaski","Lamjung","Manang","Mustang","Myagdi","Nawalparari East","Parbat","Syangja","Tanahu"]},
{id:"lumbini",en:"Lumbini Province",ne:"लुम्बिनी प्रदेश",districts:["Arghakhanchi","Banke","Bardiya","Dang","Gulmi","Kapilbastu","Nawalparasi West","Palpa","Pyuthan","Rolpa","Rukum East","Rupandehi"]},
{id:"karnali",en:"Karnali Province",ne:"कर्णाली प्रदेश",districts:["Dailekh","Dolpa","Humla","Jajarkot","Jumla","Kalikot","Mugu","Rukum West","Salyan","Surkhet"]},
{id:"sudurpashchim",en:"Sudurpashchim Province",ne:"सुदूरपश्चिम प्रदेश",districts:["Achham","Baitadi","Bajhang","Bajura","Dadeldhura","Darchula","Doti","Kailali","Kanchanpur"]}
];
async function loadAdministrativeAreas() {
 const response=await fetch("./nepal-local-levels.json");
 if(!response.ok) throw new Error("Could not load district list.");
 const data=await response.json();
 const byName=new Map(data.districts.map(d=>[d.en,d]));
 const provinceSelect=$("province"), districtSelect=$("district"), search=$("districtSearch");
 // Rebuild the province menu from the single canonical list to prevent duplicates.
 provinceSelect.innerHTML='<option value="">Choose your province / प्रदेश छान्नुहोस्</option>';
 provinces.forEach(p=>{const option=document.createElement("option");option.value=p.id;option.textContent=`${p.en} / ${p.ne}`;provinceSelect.appendChild(option);});
 provinces.forEach(p=>{
  districtsByProvince.set(p.id,p.districts.map(name=>byName.get(name)).filter(Boolean));
 });
 function renderDistricts(){
  const q=search.value.trim().toLocaleLowerCase(), selected=districtSelect.value;
  const choices=(districtsByProvince.get(provinceSelect.value)||[]).filter(d=>!q||d.en.toLocaleLowerCase().includes(q)||d.ne.includes(q));
  districtSelect.innerHTML='<option value="">Choose your district</option>';
  choices.forEach(d=>{const o=document.createElement("option");o.value=d.code;o.textContent=`${d.en} / ${d.ne}`;districtSelect.appendChild(o);});
  districtSelect.disabled=!provinceSelect.value;
  if(choices.some(d=>d.code===selected)) districtSelect.value=selected;
  if(provinceSelect.value&&!choices.length) districtSelect.innerHTML='<option value="">No matching districts</option>';
  if(!provinceSelect.value) districtSelect.innerHTML='<option value="">First choose a province</option>';
 }
 provinceSelect.addEventListener("change",()=>{
  search.value="";districtSelect.value="";$("localLevelName").innerHTML='<option value="">First choose a district</option>';$("localLevelName").disabled=true;$("localLevelType").value="";renderDistricts();
 });
 search.addEventListener("input",renderDistricts);
 localLevelsByDistrict=new Map();
 data.localLevels.forEach(level=>{if(!localLevelsByDistrict.has(level.districtCode))localLevelsByDistrict.set(level.districtCode,[]);localLevelsByDistrict.get(level.districtCode).push(level);});
 districtSelect.addEventListener("change",()=>{
  const select=$("localLevelName");select.innerHTML='<option value="">Choose your local level</option>';$("localLevelType").value="";
  const matches=localLevelsByDistrict.get(districtSelect.value)||[];
  matches.sort((x,y)=>x.en.localeCompare(y.en)).forEach(level=>{const o=document.createElement("option");o.value=level.en;o.textContent=`${level.en} / ${level.ne} — ${level.typeNe}`;o.dataset.type=level.type;select.appendChild(o);});
  select.disabled=!matches.length;if(!matches.length)select.innerHTML='<option value="">No local levels found</option>';
 });
 $("localLevelName").addEventListener("change",()=>{$("localLevelType").value=$("localLevelName").selectedOptions[0]?.dataset.type||"";});
}
loadAdministrativeAreas().catch(error=>{$("formMessage").textContent=error.message;});
function setPoint(lat,lng){point={lat,lng};if(marker)marker.setLatLng(point);else marker=L.marker(point).addTo(map);$("coordinates").textContent=`${lat.toFixed(5)}, ${lng.toFixed(5)}`;}
window.addEventListener("resize",()=>map.invalidateSize());map.on("click",e=>setPoint(e.latlng.lat,e.latlng.lng));
$("locate").onclick=()=>navigator.geolocation?.getCurrentPosition(p=>{map.setView([p.coords.latitude,p.coords.longitude],16);setPoint(p.coords.latitude,p.coords.longitude);},()=>$("formMessage").textContent="Location unavailable; tap the map instead.");
$("register").onclick=async()=>{try{await createUserWithEmailAndPassword(auth,$("email").value,$("password").value);}catch(e){$("authMessage").textContent=e.message;}};
$("login").onclick=async()=>{try{await signInWithEmailAndPassword(auth,$("email").value,$("password").value);}catch(e){$("authMessage").textContent=e.message;}};
$("logout").onclick=()=>signOut(auth);
onAuthStateChanged(auth,u=>{user=u;$("authMessage").textContent=u?`Logged in: ${u.email}`:"Please log in.";loadMine();});
async function loadMine(){if(!user){mine=[];$("myReports").textContent="Log in to see your complaints.";return;}try{let s=await getDocs(query(collection(db,"reports"),where("userId","==",user.uid)));let a=s.docs.map(d=>({id:d.id,...d.data()})).sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));mine=a;$("myReports").innerHTML=a.length?a.map(r=>`<article class="report"><b>${esc(r.category)}</b> · <span class="status">${esc(r.status)}</span><p>${esc(r.description)}</p><p class="meta">Complaint no. ${esc(r.id.slice(0,6).toUpperCase())}${r.localLevelName?` · ${esc(r.localLevelType||"Local government")}: ${esc(r.localLevelName)}`:""}${r.ward?` · Ward ${esc(r.ward)}`:""}</p>${r.adminNote?`<p class="reply">Office reply: ${esc(r.adminNote)}</p>`:""}${r.photoUrl?`<img src="${esc(r.photoUrl)}" alt="Report photo">`:""}<button type="button" class="danger" data-id="${esc(r.id)}" aria-label="Delete complaint ${esc(r.id.slice(0,6).toUpperCase())}">Delete</button></article>`).join(""):"No complaints yet.";}catch(e){$("myReports").textContent=e.message;}}
$("reportForm").onsubmit=async e=>{e.preventDefault();if(!user)return $("formMessage").textContent="Log in first.";if(!point)return $("formMessage").textContent="Choose a location on the map.";let f=$("photo").files[0];if(f&&f.size>3*1024*1024)return $("formMessage").textContent="Photo must be under 3 MB.";let text=$("description").value.trim();if(text.length<8)return $("formMessage").textContent="Please describe the problem in at least 8 characters.";const sameReportCount=mine.filter(r=>
r.category===$("category").value &&
(r.districtName||"")===$("district").selectedOptions[0]?.textContent.split(" / ")[0] &&
(r.localLevelName||"")===$("localLevelName").value &&
Number(r.ward)===Number($("ward").value) &&
(r.description||"").trim().toLocaleLowerCase()===text.toLocaleLowerCase()
).length;
if(sameReportCount>=3)return $("formMessage").textContent="This same complaint has already been submitted 3 times. Please do not submit it again.";let b=e.submitter;b.disabled=true;try{let wait=await waitMessage(user.uid);if(wait)return $("formMessage").textContent=wait;let photoUrl="";if(f){let up=await uploadBytes(ref(storage,`reports/${user.uid}/${Date.now()}-${f.name.replace(/[^\w.-]/g,"_")}`),f);photoUrl=await getDownloadURL(up.ref);}await submitLimited("reports",user.uid,{userId:user.uid,userEmail:user.email,category:$("category").value,districtName:$("district").selectedOptions[0]?.textContent.split(" / ")[0]||"",localLevelType:$("localLevelType").value,localLevelName:$("localLevelName").value,ward:Number($("ward").value),description:text,location:point,photoUrl,status:"Pending",createdAt:serverTimestamp()});$("formMessage").textContent="Complaint submitted. It will appear in the admin dashboard.";e.target.reset();point=null;if(marker){map.removeLayer(marker);marker=null;}$("coordinates").textContent="No location selected.";loadMine();}catch(err){$("formMessage").textContent=err.message;}finally{b.disabled=false;}};
// Delete only a report in the signed-in user's own loaded report list.
// Firestore rules independently enforce resource.data.userId == request.auth.uid.
$("myReports").onclick=async e=>{
  const button=e.target.closest("button.danger[data-id]");
  if(!button)return;
  const reportId=button.dataset.id;
  const report=mine.find(r=>r.id===reportId);
  if(!user||!report||report.userId!==user.uid){
    $("formMessage").textContent="You can only delete your own complaints.";
    return;
  }
  if(!window.confirm("Delete this complaint? This action cannot be undone."))return;
  button.disabled=true;
  button.textContent="Deleting…";
  try{
    await deleteDoc(doc(db,"reports",reportId));
    $("formMessage").textContent="Complaint deleted successfully.";
    await loadMine();
  }catch(err){
    button.disabled=false;
    button.textContent="Delete";
    $("formMessage").textContent="Could not delete complaint: "+err.message;
  }
};
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
