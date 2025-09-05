// script.js - shared by all pages
(function(){
  // Utility: bytes from base64
  function b64SizeKB(b64) {
    if (!b64) return 0;
    const len = b64.length;
    // exclude data:*/*;base64, prefix
    const idx = b64.indexOf('base64,');
    const core = idx>=0 ? b64.slice(idx+7) : b64;
    // approximate bytes = (length * 3) / 4
    const bytes = Math.ceil(core.length * 3 / 4);
    return Math.round(bytes / 1024);
  }

  // Page: index.html (upload)
  const uploadEl = document.getElementById('upload');
  const qualityEl = document.getElementById('quality');
  const qval = document.getElementById('qval');
  const resizeEl = document.getElementById('resize');
  const goCompress = document.getElementById('goCompress');
  const clearAll = document.getElementById('clearAll');
  const fileArea = document.getElementById('file-area');

  if (qval && qualityEl) {
    qval.textContent = qualityEl.value + '%';
    qualityEl.addEventListener('input', ()=> qval.textContent = qualityEl.value + '%');
  }

  if (fileArea) {
    // click file area triggers file input
    fileArea.addEventListener('click', ()=> uploadEl && uploadEl.click());
  }

  if (goCompress) {
    goCompress.addEventListener('click', ()=> {
      if (!uploadEl || !uploadEl.files || !uploadEl.files[0]) {
        alert('⚠ Please choose an image before proceeding.');
        return;
      }
      const file = uploadEl.files[0];
      // limit file size optionally (e.g., 12MB)
      const maxMB = 18;
      if (file.size > maxMB * 1024 * 1024) {
        if (!confirm(`Image is larger than ${maxMB}MB. Compressing may be slow. Continue?`)) return;
      }
      const reader = new FileReader();
      reader.onload = function(e) {
        const data = e.target.result;
        // Save to localStorage
        localStorage.setItem('ic_original', data);
        localStorage.setItem('ic_quality', qualityEl ? qualityEl.value : '70');
        localStorage.setItem('ic_resize', resizeEl && resizeEl.value ? resizeEl.value : '');
        // clear any previous compressed
        localStorage.removeItem('ic_compressed');
        // go to progress page
        window.location.href = 'progress.html';
      };
      reader.readAsDataURL(file);
    });
  }

  if (clearAll) {
    clearAll.addEventListener('click', ()=> {
      if (confirm('Clear saved image and settings?')) {
        if (uploadEl) uploadEl.value = '';
        if (qualityEl) qualityEl.value = 70;
        if (qval) qval.textContent = '70%';
        if (resizeEl) resizeEl.value = '';
        localStorage.removeItem('ic_original');
        localStorage.removeItem('ic_compressed');
        localStorage.removeItem('ic_quality');
        localStorage.removeItem('ic_resize');
      }
    });
  }

  // Page: progress.html
  const progressBar = document.getElementById('progressBar');
  const progressText = document.getElementById('progressText');
  const stageText = document.getElementById('stageText');
  const brief = document.getElementById('brief');

  if (progressBar && progressText && stageText) {
    // Get original data
    const original = localStorage.getItem('ic_original');
    const quality = parseInt(localStorage.getItem('ic_quality') || '70', 10) / 100;
    const resizeVal = parseInt(localStorage.getItem('ic_resize') || '0', 10);

    if (!original) {
      alert('No image found. Please upload first.');
      window.location.href = 'index.html';
    } else {
      // create image object
      const img = new Image();
      let imageLoaded = false;
      img.onload = function() {
        imageLoaded = true;
        stageText.textContent = 'Image loaded';
        if (brief) brief.textContent = `Original: ${b64SizeKB(original)} KB • dimensions: ${img.width}×${img.height}`;
      };
      img.onerror = function(){
        alert('Failed to read the image. Try another file.');
        window.location.href = 'index.html';
      };
      img.src = original;

      // simulate progress while ensuring compression only runs when imageLoaded
      let progress = 0;
      stageText.textContent = 'Preparing';
      const tick = 120; // ms
      const interval = setInterval(()=> {
        // progress growth logic: ramp fast then slow
        if (progress < 60) progress += 8; 
        else if (progress < 90) progress += 4;
        else progress += 2;
        if (progress > 99) progress = 99;

        progressBar.style.width = progress + '%';
        progressText.textContent = Math.round(progress) + '%';

        if (imageLoaded && progress >= 90) {
          // perform actual compression
          clearInterval(interval);
          stageText.textContent = 'Compressing';
          // do real compression in a microtask (so UI updates)
          setTimeout(()=> {
            try {
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');

              const targetWidth = (resizeVal && resizeVal > 0) ? resizeVal : img.width;
              const scale = targetWidth / img.width;
              const targetHeight = Math.round(img.height * scale);

              canvas.width = targetWidth;
              canvas.height = targetHeight;
              ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

              // Determine output type: keep jpeg for compression (PNG no quality effect)
              // We'll output JPEG (better compression) regardless of input to get smaller sizes.
              const outType = 'image/jpeg';
              const compressedData = canvas.toDataURL(outType, quality);

              localStorage.setItem('ic_compressed', compressedData);

              // finish animation to 100% then redirect to preview
              progressBar.style.width = '100%';
              progressText.textContent = '100%';
              stageText.textContent = 'Done';

              // show small summary
              if (brief) brief.textContent = `Original: ${b64SizeKB(original)} KB → Compressed: ${b64SizeKB(compressedData)} KB`;

              setTimeout(()=> {
                window.location.href = 'preview.html';
              }, 700);

            } catch (err) {
              alert('Compression failed: '+ (err && err.message ? err.message : err));
              window.location.href = 'index.html';
            }
          }, 120);
        }
      }, tick);
    }
  }

  // Page: preview.html
  const origImg = document.getElementById('origImg');
  const compImg = document.getElementById('compImg');
  const origSize = document.getElementById('origSize');
  const compSize = document.getElementById('compSize');
  const downloadBtn = document.getElementById('downloadBtn');

  if (origImg && compImg && downloadBtn) {
    const original = localStorage.getItem('ic_original');
    const compressed = localStorage.getItem('ic_compressed');

    if (!original || !compressed) {
      alert('Required data missing. Upload and compress again.');
      window.location.href = 'index.html';
    } else {
      origImg.src = original;
      compImg.src = compressed;
      origSize.textContent = `Size: ${b64SizeKB(original)} KB`;
      compSize.textContent = `Size: ${b64SizeKB(compressed)} KB`;

      downloadBtn.addEventListener('click', function(e){
        // download compressed
        const link = document.createElement('a');
        link.href = compressed;
        // try to keep extension .jpg
        link.download = 'image-compressed.jpg';
        document.body.appendChild(link);
        link.click();
        link.remove();
        // go to thank you page
        setTimeout(()=> window.location.href = 'download.html', 300);
      });
    }
  }

  // No page-specific code for download.html except confetti which is inline there.
})();
