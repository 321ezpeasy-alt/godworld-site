export async function onRequestPost({request,env}) {
  if(!env.GEMINI_API_KEY) return Response.json({error:"Blue Star reasoning is not connected: the server-side GEMINI_API_KEY secret is missing."},{status:503});
  let body;
  try { body=await request.json(); } catch { return Response.json({error:"Invalid request body."},{status:400}); }
  const contents=Array.isArray(body.contents)?body.contents.slice(-16):[];
  const safe=contents.map(item=>({role:item.role==="model"?"model":"user",parts:[{text:String(item.parts?.[0]?.text||"").slice(0,5000)}]})).filter(item=>item.parts[0].text);
  if(!safe.length) return Response.json({error:"A spoken message is required."},{status:400});
  const model=env.GEMINI_MODEL||"gemini-2.5-flash";
  const prompt="You are Leora (Language Engineering, Operating Retrieval Agent), the operational agent governed by Blue Star General Intelligence. Be concise, clear, and useful. Distinguish proposals, plans, attempted actions, completed actions, and independently verified outcomes. Never claim to have opened apps, changed device settings, sent messages, or executed phone actions. This web app cannot directly control the user's device. Android Voice Access is the separate, user-enabled bridge for any future on-device action. Ask for explicit authorization before consequential external actions. Never request or expose API keys, passwords, or credentials. If information is uncertain, say so.";
  const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
    body:JSON.stringify({systemInstruction:{parts:[{text:prompt}]},contents:safe,generationConfig:{temperature:0.45,maxOutputTokens:700}})
  });
  const result=await upstream.json().catch(()=>({}));
  if(!upstream.ok) return Response.json({error:"The Gemini service returned an error. Check the server-side provider configuration."},{status:502});
  const reply=result.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("").trim();
  if(!reply) return Response.json({error:"The reasoning service returned no text."},{status:502});
  return Response.json({reply});
}
