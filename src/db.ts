import Dexie, { type Table } from 'dexie';
import type { Track,AudioFile,Playlist,HistoryEntry,PlayerSnapshot } from './model';
class MusicDB extends Dexie {
 tracks!:Table<Track,string>; files!:Table<AudioFile,string>; favorites!:Table<{trackId:string},string>; playlists!:Table<Playlist,string>; history!:Table<HistoryEntry,number>; settings!:Table<PlayerSnapshot,string>; locks!:Table<{id:string;owner:string;expires:number},string>;
 constructor(){super('lanzo-music');this.version(1).stores({tracks:'id,source',files:'trackId,key',favorites:'trackId',playlists:'id',history:'++id,trackId,playedAt'});this.version(2).stores({files:'trackId,key,digest',history:'++id,trackId,playedAt,[trackId+playedAt]',settings:'id',locks:'id'});}
}
export const db=new MusicDB();
export async function favorite(t:Track){await db.transaction('rw',db.tracks,db.favorites,async()=>{await db.tracks.put(t);if(await db.favorites.get(t.id))await db.favorites.delete(t.id);else await db.favorites.put({trackId:t.id});});}
export async function remember(t:Track){await db.transaction('rw',db.tracks,db.history,async()=>{await db.tracks.put(t);await db.history.add({trackId:t.id,playedAt:Date.now()});});}
