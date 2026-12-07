import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import type { Establishment } from '../types/database'
export function useEstablishment(){const {user}=useAuth();const [establishment,setEstablishment]=useState<Establishment|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');useEffect(()=>{let live=true;async function load(){if(!supabase||!user){setLoading(false);return}const {data,error}=await supabase.from('establishments').select('*').eq('owner_id',user.id).maybeSingle();if(!live)return;if(error)setError(error.message);setEstablishment(data as Establishment|null);setLoading(false)}void load();return()=>{live=false}},[user]);return {establishment,loading,error,setEstablishment}}
