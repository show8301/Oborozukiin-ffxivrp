/* global document, File, FileReader, createImageBitmap, Blob, performance */
export const runCanvasCase = async ({ name, width, height, noise, type }) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d');
        if (noise) {
          const data = context.createImageData(width, height); let seed = 123456;
          for (let i = 0; i < data.data.length; i += 4) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            data.data[i] = seed & 255; data.data[i+1] = (seed >>> 8) & 255; data.data[i+2] = (seed >>> 16) & 255; data.data[i+3] = 255;
          }
          context.putImageData(data,0,0);
        } else {
          const gradient = context.createLinearGradient(0,0,width,height); gradient.addColorStop(0,'#322142'); gradient.addColorStop(1,'#d5c8aa');
          context.fillStyle = gradient; context.fillRect(0,0,width,height);
          if (name === 'scene') {
            context.fillStyle = '#eee7d8'; context.fillRect(width*.1,height*.15,width*.8,height*.7);
            context.fillStyle = '#713e4b'; context.font = '180px sans-serif'; context.fillText('CANVAS TEST 4096',width*.12,height*.48);
            context.strokeStyle = '#242b39'; context.lineWidth = 6;
            for(let i=0;i<14;i++) context.strokeRect(width*.12+i*230,height*.6,150,100);
          }
          if (name === 'transparent') context.clearRect(0,0,16,12);
          if (name === 'orientation') {
            context.fillStyle = 'red'; context.fillRect(0,0,width/2,height);
            context.fillStyle = 'blue'; context.fillRect(width/2,0,width/2,height);
          }
        }
        let source = await new Promise(resolve => canvas.toBlob(resolve,type,.95));
        if (name === 'orientation') {
          const jpeg = new Uint8Array(await source.arrayBuffer());
          const exif = new Uint8Array([0xff,0xe1,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,0x12,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0]);
          source = new Blob([jpeg.slice(0,2),exif,jpeg.slice(2)],{type});
        }
        const attempts = [];
        const started = performance.now();
        try {
          const blob = await globalThis.CanvasPreparation.prepareImage(new File([source],name,{type}),undefined,{onAttempt: item => attempts.push(item)});
          const bitmap = await createImageBitmap(blob);
          const check = document.createElement('canvas'); check.width=bitmap.width;check.height=bitmap.height;
          const c = check.getContext('2d');c.drawImage(bitmap,0,0);
          const alpha = c.getImageData(0,0,1,1).data[3];
          const dimensions = {width:bitmap.width,height:bitmap.height};bitmap.close();check.width=0;check.height=0;
          const data = await new Promise(resolve => { const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob); });
          return {name,sourceBytes:source.size,sourceWidth:width,sourceHeight:height,sourceType:type,bytes:blob.size,type:blob.type,...dimensions,alpha,attempts,elapsedMs:Math.round(performance.now()-started),data};
        } catch(error) { return {name,error:error.message,attempts}; }
        finally {canvas.width=0;canvas.height=0;}
      };
