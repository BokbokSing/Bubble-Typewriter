export function validateUpload(file:File){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('请选择 PNG、JPG 或 WebP 图片。');
  if(file.size>10*1024*1024)throw new Error('请选择 10 MB 以内的图片。');
}
export async function readUpload(file:File):Promise<string>{
  validateUpload(file);
  const url=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('图片读取失败，请重试。'));reader.readAsDataURL(file);});
  await new Promise<void>((resolve,reject)=>{const image=new Image();image.onload=()=>image.naturalWidth*image.naturalHeight>20000000?reject(new Error('请选择 2000 万像素以内的图片。')):resolve();image.onerror=()=>reject(new Error('图片无法打开，请换一张。'));image.src=url;});
  return url;
}
