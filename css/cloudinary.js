/* ═══════════════════════════════════════════════
   CampusFlow — cloudinary.js
   Image upload via Cloudinary
   Cloud: drbdkcl6f | Preset: campusflow_uploads
   ═══════════════════════════════════════════════ */

window.CF_IMG = {
  CLOUD: 'drbdkcl6f',
  PRESET: 'campusflow_uploads',

  /* Upload a file, returns the secure URL */
  upload: async function(file, onProgress) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', this.PRESET);
    fd.append('cloud_name', this.CLOUD);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `https://api.cloudinary.com/v1_1/${this.CLOUD}/auto/upload`);
      if (onProgress) {
        xhr.upload.onprogress = e => {
          if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
        };
      }
      xhr.onload = () => {
        const res = JSON.parse(xhr.responseText);
        if (res.secure_url) resolve(res.secure_url);
        else reject(new Error(res.error?.message || 'Upload failed'));
      };
      xhr.onerror = () => reject(new Error('Upload failed'));
      xhr.send(fd);
    });
  },

  /* Render an upload widget in a container element */
  widget: function(containerId, opts) {
    opts = opts || {};
    const el = document.getElementById(containerId);
    if (!el) return;

    el.innerHTML = `
      <div style="border:2px dashed var(--border);border-radius:10px;padding:24px;text-align:center;cursor:pointer;transition:border-color .15s;background:var(--bg)" id="${containerId}_drop">
        <div style="font-size:32px;margin-bottom:8px">📷</div>
        <div style="font-size:14px;font-weight:700;color:var(--ink);margin-bottom:4px">${opts.label || 'Upload Image'}</div>
        <div style="font-size:12px;color:var(--ink3);margin-bottom:12px">${opts.hint || 'Click or drag a photo here'}</div>
        <input type="file" id="${containerId}_input" accept="image/*,application/pdf" style="display:none" ${opts.multiple ? 'multiple' : ''}/>
        <button class="btn btn-primary btn-sm" type="button" onclick="document.getElementById('${containerId}_input').click()">Choose File</button>
        <div id="${containerId}_progress" style="display:none;margin-top:12px">
          <div style="background:var(--border);border-radius:20px;height:6px;overflow:hidden">
            <div id="${containerId}_bar" style="background:var(--sky);height:6px;width:0;transition:width .3s;border-radius:20px"></div>
          </div>
          <div id="${containerId}_pct" style="font-size:12px;color:var(--ink3);margin-top:4px">Uploading...</div>
        </div>
        <div id="${containerId}_preview" style="margin-top:12px;display:none">
          <img id="${containerId}_img" style="max-width:100%;max-height:200px;border-radius:8px;border:1px solid var(--border)" src=""/>
          <div id="${containerId}_url" style="font-size:11px;color:var(--green);margin-top:6px;font-weight:700">✓ Uploaded successfully</div>
        </div>
      </div>`;

    const input = document.getElementById(`${containerId}_input`);
    const drop  = document.getElementById(`${containerId}_drop`);

    // Drag and drop
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.style.borderColor = 'var(--sky)'; });
    drop.addEventListener('dragleave', () => { drop.style.borderColor = 'var(--border)'; });
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.style.borderColor = 'var(--border)';
      if (e.dataTransfer.files[0]) CF_IMG._handleFile(e.dataTransfer.files[0], containerId, opts);
    });

    input.addEventListener('change', () => {
      if (input.files[0]) CF_IMG._handleFile(input.files[0], containerId, opts);
    });
  },

  _handleFile: async function(file, containerId, opts) {
    const prog = document.getElementById(`${containerId}_progress`);
    const bar  = document.getElementById(`${containerId}_bar`);
    const pct  = document.getElementById(`${containerId}_pct`);
    const prev = document.getElementById(`${containerId}_preview`);
    const img  = document.getElementById(`${containerId}_img`);

    prog.style.display = 'block';
    prev.style.display = 'none';

    try {
      const url = await CF_IMG.upload(file, p => {
        bar.style.width = p + '%';
        pct.textContent = p + '% uploaded...';
      });
      prog.style.display = 'none';
      prev.style.display = 'block';
      if (file.type.startsWith('image/')) img.src = url;
      else img.style.display = 'none';
      // Store URL on the container
      document.getElementById(containerId).dataset.uploadUrl = url;
      if (typeof opts.onUpload === 'function') opts.onUpload(url);
      if (window.CF) CF.toast('File uploaded successfully!', 'success');
    } catch(e) {
      prog.style.display = 'none';
      if (window.CF) CF.toast('Upload failed. Please try again.', 'error');
    }
  },

  /* Get uploaded URL from widget */
  getUrl: function(containerId) {
    return document.getElementById(containerId)?.dataset.uploadUrl || null;
  }
};
