// Only the playback controls move on disconnect. Room administration stays with the owner.
export function controller(room){
  const members=room.members||{};
  if(Object.hasOwn(members,room.owner))return room.owner;
  return Object.keys(members).filter(uid=>!room.banned?.[uid]).sort((a,b)=>
    (Number(members[a]?.t)||0)-(Number(members[b]?.t)||0)||(a<b?-1:a>b?1:0))[0];
}
