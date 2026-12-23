import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { apiRequest } from '../services/api';
import { Alert } from '../utils/dialog';

type Entry = {id:string; name:string; status:string; kind:string; updated_at:string; reason?:string};
type Lists = Record<string,string[]>;
type Change = { name: string; add: string[]; remove: string[] };
const Context = createContext<{
  entries: Entry[]; failed:boolean; refresh:()=>void; unread:number; read:()=>void;
  lists: Lists; save:(name:string,values:string[])=>void;
}>(null!);
export const useCommunity = () => useContext(Context);

export function CommunityProvider({children}: {children: React.ReactNode}) {
  const {user,offlineOwner} = useAuth();
  const id = user?.id ?? offlineOwner;
  const online = user?.role === 'user';
  const [data,setData] = useState<{id:string; entries:Entry[]; seen:string[]; lists:Lists; failed:boolean}>();
  const [version,bump] = useState(0);
  const refresh = useCallback(() => bump(v=>v+1),[]);
  const state = data?.id === id ? data : undefined;
  const key = 'vivu.community.' + id;
  const [queue,setQueue] = useState<{id:string; changes:Change[]}>();
  const changes = queue?.id === id ? queue?.changes : undefined;
  useEffect(() => {
    if (!id) return;
    let active = true;
    async function restore(owner:string) {
      const raw = await AsyncStorage.getItem(key);
      const cache = JSON.parse(raw || '{}');
      const lists:Lists = cache.lists ?? {};
      const pending:Change[] = cache.changes ?? [];
      if (!raw) {
        const old = async (name:string):Promise<string[]> => JSON.parse(await AsyncStorage.getItem('vivu.local.'+owner+'.'+name) || '[]');
        const folders = await old('folders');
        for (const name of ['folders','visited',...folders.map(f=>'folder.'+f)]) {
          const list = await old(name);
          if (list.length) { lists[name]=list; pending.push({name,add:list,remove:[]}); }
        }
      }
      if (!active) return;
      setData({id:owner, entries:[], seen:cache.seen ?? [], lists, failed:false});
      setQueue({id:owner,changes:pending});
    }
    void restore(id).catch(() => {
      if (active) Alert.alert('Vivu AI','Không thể đọc bộ sưu tập trên máy.');
    });
    return () => {active=false;};
  },[id,key]);
  useEffect(() => {
    if (!state || !changes) return;
    void AsyncStorage.setItem(key,JSON.stringify({lists:state.lists,seen:state.seen,changes}))
      .catch(()=>Alert.alert('Vivu AI','Không lưu được bộ sưu tập trên máy.'));
  },[key,state,changes]);
  useEffect(() => {
    if (!online || !changes || !id) return;
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    const update = async () => {
      try {
        if (changes.length) {
          await apiRequest('/itineraries/mine/lists',{method:'PATCH',body:JSON.stringify(changes[0])});
          if (active) setQueue({id,changes:changes.slice(1)});
          return;
        }
        const [entries, lists] = await Promise.all([
          apiRequest<Entry[]>('/itineraries/mine/activity'),apiRequest<Lists>('/itineraries/mine/lists')
        ]);
        if (active) setData(prev => prev?.id===id ? {...prev,entries,lists,failed:false}:prev);
      } catch { if (active) setData(prev=>prev?.id===id ? {...prev,failed:true}:prev); }
      if (active) timer=setTimeout(update,changes.length ? 15000 : 60000);
    };
    void update();
    return ()=>{active=false; clearTimeout(timer);};
  },[id,online,changes,version]);
  const entries = state?.entries ?? [];
  const keys = entries.map(e=>e.id+e.updated_at+e.status);
  const unread = keys.filter(k=>!state?.seen.includes(k)).length;
  const read = () => setData(prev=>prev && {...prev,seen:keys});
  const save = (name:string,values:string[]) => {
    if (!id || !state || !changes) { Alert.alert('Vivu AI','Đang tải bộ sưu tập. Vui lòng thử lại.'); return; }
    const before = state.lists[name] ?? [];
    const change = { name, add:values.filter(v=>!before.includes(v)), remove:before.filter(v=>!values.includes(v)) };
    setData(prev=>prev && {...prev,lists:{...prev.lists,[name]:values}});
    setQueue(prev=>({id,changes:[...(prev?.changes??[]),change]}));
  };
  return <Context.Provider value={{entries,failed:!!state?.failed,unread,read,refresh,lists:state?.lists??{},save}}>{children}</Context.Provider>;
}
