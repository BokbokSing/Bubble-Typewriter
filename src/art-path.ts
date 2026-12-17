/** The XHS release keeps game artwork in the main package, outside assets/. */
export const asset=(name:string)=>`${import.meta.env.BASE_URL}${import.meta.env.VITE_SEA_ART_DIR||'assets'}/${name}`;
