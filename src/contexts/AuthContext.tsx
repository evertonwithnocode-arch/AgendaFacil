import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
type AuthValue = { session: Session | null; user: User | null; loading: boolean; configured: boolean; signOut: () => Promise<void> }
const AuthContext = createContext<AuthValue>({ session: null, user: null, loading: true, configured: isSupabaseConfigured, signOut: async () => {} })
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }: { children: ReactNode }) {
 const [session,setSession]=useState<Session|null>(null); const [loading,setLoading]=useState(true)
 useEffect(()=>{if(!supabase){setLoading(false);return} void supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)});const {data}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setLoading(false)});return()=>data.subscription.unsubscribe()},[])
 const signOut=async()=>{if(supabase)await supabase.auth.signOut()}
 return <AuthContext.Provider value={{session,user:session?.user??null,loading,configured:isSupabaseConfigured,signOut}}>{children}</AuthContext.Provider>
}
