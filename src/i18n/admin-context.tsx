'use client'
import {createContext,useContext} from 'react'
import {adminText} from './admin'
const languageContext=createContext('en')
export function AdminLanguage({language,children}:{language:string;children:React.ReactNode}){
 return <languageContext.Provider value={language}>{children}</languageContext.Provider>
}
export function useAdminText(){return adminText(useContext(languageContext))}
