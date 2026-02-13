/**
 * SignaturePad - A smooth canvas-based signature drawing pad
 * @version 2.0.0
 * @author Rahul S
 * @license MIT
 */
class SignaturePad {
  /**
   * Creates a new SignaturePad instance
   * @param {string|HTMLElement} container - CSS selector or DOM element to contain the signature pad
   * @param {Object} options - Configuration options
   */
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!this.container) {
      throw new Error('Container element not found');
    }

    // Default options
    this.options = Object.assign({
      penColor: '#000000',
      penSize: 2,
      minWidth: 0.5,
      maxWidth: 4,
      velocitySmoothing: true,
      backgroundColor: '#FFFFFF',
      width: null,
      height: 200,
      showDate: false,
      showCustomText: false,
      customText: '',
      addBorder: false,
      format: 'png',
      className: 'signature-pad',
      dark: false,
      penCursor: true,
      showToasts: true
    }, options);

    // State variables
    this.isDrawing = false;
    this.hasSignature = false;
    this.currentPath = [];
    this.drawingHistory = [];
    this.redoStack = [];
    this._lastVelocity = 0;
    this._lastWidth = (this.options.minWidth + this.options.maxWidth) / 2;
    this._lastPoint = null;
    this._boundResizeHandler = () => this._resizeCanvas();
    this._boundKeyHandler = (e) => this._handleKeyboard(e);

    this._init();
  }

  // SVG icons for buttons
  static get ICONS() {
    return {
      clear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
      undo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M3 13a9 9 0 0118 0 9 9 0 01-9 9 9 9 0 01-7.5-4"/></svg>',
      redo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M21 13a9 9 0 00-18 0 9 9 0 009 9 9 9 0 007.5-4"/></svg>',
      save: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
      download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
    };
  }

  /**
   * Initializes the signature pad UI
   * @private
   */
  _init() {
    this.container.classList.add(this.options.className);
    if (this.options.dark) {
      this.container.classList.add('dark');
    }

    // Main wrapper
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'sigpad-wrapper';

    // Canvas container
    this.canvasContainer = document.createElement('div');
    this.canvasContainer.className = 'sigpad-canvas-container';
    this.canvasContainer.style.height = this.options.height + 'px';

    // Drawing canvas
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sigpad-canvas';
    if (this.options.penCursor) {
      this.canvas.classList.add('pen-cursor');
    }
    this.ctx = this.canvas.getContext('2d');

    // Empty state with signature line
    this.emptyMessage = document.createElement('div');
    this.emptyMessage.className = 'sigpad-empty-message';
    this.emptyMessage.innerHTML = '<div class="sigpad-empty-content">' +
      '<span class="sigpad-empty-icon">' +
        '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M17 3a2.83 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>' +
        '</svg>' +
      '</span>' +
      '<span class="sigpad-empty-text">Sign here</span>' +
      '<div class="sigpad-signature-line"></div>' +
    '</div>';

    // Toast container
    this.toastContainer = document.createElement('div');
    this.toastContainer.className = 'sigpad-toast-container';

    // Assemble canvas area
    this.canvasContainer.appendChild(this.canvas);
    this.canvasContainer.appendChild(this.emptyMessage);
    this.canvasContainer.appendChild(this.toastContainer);
    this.wrapper.appendChild(this.canvasContainer);

    // Controls
    this.controls = document.createElement('div');
    this.controls.className = 'sigpad-controls';

    this.clearButton = this._createButton('Clear', 'sigpad-btn sigpad-btn-clear', SignaturePad.ICONS.clear);
    this.undoButton = this._createButton('Undo', 'sigpad-btn sigpad-btn-undo', SignaturePad.ICONS.undo);
    this.redoButton = this._createButton('Redo', 'sigpad-btn sigpad-btn-redo', SignaturePad.ICONS.redo);
    this.saveButton = this._createButton('Save', 'sigpad-btn sigpad-btn-save', SignaturePad.ICONS.save);
    this.downloadButton = this._createButton('Download', 'sigpad-btn sigpad-btn-download', SignaturePad.ICONS.download);

    this.controls.appendChild(this.clearButton);
    this.controls.appendChild(this.undoButton);
    this.controls.appendChild(this.redoButton);
    this.controls.appendChild(this.saveButton);
    this.controls.appendChild(this.downloadButton);

    this.wrapper.appendChild(this.controls);
    this.container.appendChild(this.wrapper);

    this._resizeCanvas();
    this._setupEventListeners();
    this._setPenProperties();
    this._updateButtonStates();
  }

  /**
   * Creates a button element with icon and label
   * @private
   */
  _createButton(text, className, iconSvg) {
    const button = document.createElement('button');
    button.className = className;
    button.innerHTML = iconSvg + '<span>' + text + '</span>';
    button.setAttribute('title', text);
    return button;
  }

  /**
   * Sets up all event listeners
   * @private
   */
  _setupEventListeners() {
    window.addEventListener('resize', this._boundResizeHandler);
    document.addEventListener('keydown', this._boundKeyHandler);

    // Mouse events
    this.canvas.addEventListener('mousedown', (e) => this._startDrawing(e));
    this.canvas.addEventListener('mousemove', (e) => this._draw(e));
    this.canvas.addEventListener('mouseup', () => this._stopDrawing());
    this.canvas.addEventListener('mouseout', () => this._stopDrawing());

    // Touch events
    this.canvas.addEventListener('touchstart', (e) => this._startDrawing(e));
    this.canvas.addEventListener('touchmove', (e) => this._draw(e));
    this.canvas.addEventListener('touchend', () => this._stopDrawing());

    // Button events
    this.clearButton.addEventListener('click', () => this.clear());
    this.undoButton.addEventListener('click', () => this.undo());
    this.redoButton.addEventListener('click', () => this.redo());
    this.saveButton.addEventListener('click', () => this._save());
    this.downloadButton.addEventListener('click', () => this.download());
  }

  /**
   * Handles keyboard shortcuts
   * @private
   */
  _handleKeyboard(e) {
    // Only handle if the signature pad container or its children are focused, or body is
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
      } else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') {
        e.preventDefault();
        this.redo();
      }
    }
  }

  /**
   * Shows a toast notification
   * @private
   */
  _showToast(message, type = 'info') {
    if (!this.options.showToasts) return;

    const toast = document.createElement('div');
    toast.className = 'sigpad-toast sigpad-toast-' + type;

    const icons = {
      success: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      error: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };

    toast.innerHTML = (icons[type] || icons.info) + '<span>' + message + '</span>';
    this.toastContainer.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
      toast.classList.add('sigpad-toast-show');
    });

    // Remove after delay
    setTimeout(() => {
      toast.classList.remove('sigpad-toast-show');
      toast.classList.add('sigpad-toast-hide');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 2000);
  }

  /**
   * Updates button enabled/disabled states
   * @private
   */
  _updateButtonStates() {
    this.undoButton.disabled = this.drawingHistory.length === 0;
    this.redoButton.disabled = this.redoStack.length === 0;
    this.clearButton.disabled = !this.hasSignature;
    this.saveButton.disabled = !this.hasSignature;
    this.downloadButton.disabled = !this.hasSignature;
  }

  /**
   * Resizes the canvas to fit the container
   * @private
   */
  _resizeCanvas() {
    const width = this.options.width || this.canvasContainer.clientWidth;
    const height = this.options.height;

    if (this.canvas.width === width && this.canvas.height === height) return;

    // Store current image data
    let imageData = null;
    if (this.canvas.width > 0 && this.canvas.height > 0 && this.hasSignature) {
      imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    }

    this.canvas.width = width;
    this.canvas.height = height;
    this._setPenProperties();

    if (imageData) {
      this.ctx.putImageData(imageData, 0, 0);
    }
  }

  /**
   * Sets pen drawing properties
   * @private
   */
  _setPenProperties() {
    this.ctx.lineWidth = this.options.penSize;
    this.ctx.lineJoin = 'round';
    this.ctx.lineCap = 'round';
    this.ctx.strokeStyle = this.options.penColor;
  }

  /**
   * Calculates velocity between two points
   * @private
   */
  _calculateVelocity(point1, point2) {
    const dx = point2.x - point1.x;
    const dy = point2.y - point1.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const timeDelta = point2.time - point1.time || 1;
    return distance / timeDelta;
  }

  /**
   * Calculates stroke width based on velocity
   * @private
   */
  _getStrokeWidth(velocity) {
    if (!this.options.velocitySmoothing) {
      return this.options.penSize;
    }

    const minWidth = this.options.minWidth;
    const maxWidth = this.options.maxWidth;

    // Higher velocity = thinner line (more natural look)
    const targetWidth = Math.max(maxWidth / (velocity + 1), minWidth);

    // Smooth the width transition
    const newWidth = this._lastWidth * 0.6 + targetWidth * 0.4;
    this._lastWidth = newWidth;
    return newWidth;
  }

  /**
   * Draws a smooth quadratic Bezier curve between points
   * @private
   */
  _drawCurve(p1, p2, p3, width1, width2) {
    // Midpoints for smooth connection
    const mx1 = (p1.x + p2.x) / 2;
    const my1 = (p1.y + p2.y) / 2;
    const mx2 = (p2.x + p3.x) / 2;
    const my2 = (p2.y + p3.y) / 2;

    // Draw a series of thin lines with gradually changing width
    const steps = Math.ceil(Math.sqrt(
      (mx2 - mx1) * (mx2 - mx1) + (my2 - my1) * (my2 - my1)
    ));

    if (steps === 0) return;

    for (let i = 0; i < steps; i++) {
      const t = i / steps;

      // Quadratic bezier
      const x = (1 - t) * (1 - t) * mx1 + 2 * (1 - t) * t * p2.x + t * t * mx2;
      const y = (1 - t) * (1 - t) * my1 + 2 * (1 - t) * t * p2.y + t * t * my2;

      const nextT = (i + 1) / steps;
      const nx = (1 - nextT) * (1 - nextT) * mx1 + 2 * (1 - nextT) * nextT * p2.x + nextT * nextT * mx2;
      const ny = (1 - nextT) * (1 - nextT) * my1 + 2 * (1 - nextT) * nextT * p2.y + nextT * nextT * my2;

      // Interpolate width
      const w = width1 + (width2 - width1) * t;

      this.ctx.beginPath();
      this.ctx.moveTo(x, y);
      this.ctx.lineTo(nx, ny);
      this.ctx.lineWidth = w;
      this.ctx.stroke();
    }
  }

  /**
   * Starts a new drawing path
   * @private
   */
  _startDrawing(e) {
    e.preventDefault();
    this.isDrawing = true;
    this.redoStack = [];

    const point = this._getPointFromEvent(e);
    point.time = Date.now();
    point.width = this.options.velocitySmoothing
      ? (this.options.minWidth + this.options.maxWidth) / 2
      : this.options.penSize;

    this.currentPath = [{
      x: point.x,
      y: point.y,
      time: point.time,
      width: point.width,
      color: this.options.penColor,
      size: this.options.penSize
    }];

    this._lastPoint = point;
    this._lastWidth = point.width;
    this._lastVelocity = 0;

    // Draw a dot for single clicks
    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, point.width / 2, 0, Math.PI * 2);
    this.ctx.fillStyle = this.options.penColor;
    this.ctx.fill();
  }

  /**
   * Continues drawing along a path with smooth curves
   * @private
   */
  _draw(e) {
    if (!this.isDrawing) return;
    e.preventDefault();

    const point = this._getPointFromEvent(e);
    point.time = Date.now();

    // Calculate velocity and width
    const velocity = this._calculateVelocity(this._lastPoint, point);
    const smoothVelocity = this._lastVelocity * 0.4 + velocity * 0.6;
    this._lastVelocity = smoothVelocity;

    point.width = this._getStrokeWidth(smoothVelocity);

    this.currentPath.push({
      x: point.x,
      y: point.y,
      time: point.time,
      width: point.width,
      color: this.options.penColor,
      size: this.options.penSize
    });

    // Use Bezier curves when we have enough points
    const len = this.currentPath.length;
    if (len >= 3) {
      const p1 = this.currentPath[len - 3];
      const p2 = this.currentPath[len - 2];
      const p3 = this.currentPath[len - 1];

      this.ctx.strokeStyle = this.options.penColor;
      this._drawCurve(p1, p2, p3, p2.width, p3.width);
    } else {
      // For the first two points, draw a simple line
      this.ctx.beginPath();
      this.ctx.moveTo(this._lastPoint.x, this._lastPoint.y);
      this.ctx.lineTo(point.x, point.y);
      this.ctx.lineWidth = point.width;
      this.ctx.strokeStyle = this.options.penColor;
      this.ctx.stroke();
    }

    this._lastPoint = point;

    if (!this.hasSignature) {
      this.hasSignature = true;
      this.emptyMessage.style.display = 'none';
      this._updateButtonStates();
    }

    this._triggerEvent('draw', { point });
  }

  /**
   * Stops drawing and saves the path
   * @private
   */
  _stopDrawing() {
    if (!this.isDrawing) return;

    this.isDrawing = false;
    this.ctx.beginPath();

    if (this.currentPath.length > 0) {
      this.drawingHistory.push(this.currentPath);
      this.currentPath = [];
      this._updateButtonStates();
    }
  }

  /**
   * Gets coordinates from mouse or touch event
   * @private
   */
  _getPointFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    let x, y;

    if (e.type.includes('touch')) {
      x = (e.touches[0].clientX - rect.left) * scaleX;
      y = (e.touches[0].clientY - rect.top) * scaleY;
    } else {
      x = (e.clientX - rect.left) * scaleX;
      y = (e.clientY - rect.top) * scaleY;
    }

    return { x, y };
  }

  /**
   * Redraws the canvas from history with smooth curves
   * @private
   */
  _redrawCanvas() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (const path of this.drawingHistory) {
      if (!path.length) continue;

      // Handle legacy image-type paths
      if (path.type === 'image') continue;

      const color = path[0].color || this.options.penColor;
      this.ctx.strokeStyle = color;
      this.ctx.fillStyle = color;

      if (path.length === 1) {
        // Single dot
        const p = path[0];
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y, (p.width || p.size) / 2, 0, Math.PI * 2);
        this.ctx.fill();
        continue;
      }

      if (path.length === 2) {
        // Simple line
        this.ctx.beginPath();
        this.ctx.moveTo(path[0].x, path[0].y);
        this.ctx.lineTo(path[1].x, path[1].y);
        this.ctx.lineWidth = path[0].width || path[0].size;
        this.ctx.stroke();
        continue;
      }

      // Smooth curves for 3+ points
      for (let i = 0; i < path.length - 2; i++) {
        const p1 = path[i];
        const p2 = path[i + 1];
        const p3 = path[i + 2];
        this._drawCurve(p1, p2, p3, p2.width || p2.size, p3.width || p3.size);
      }
    }

    this._setPenProperties();
  }

  /**
   * Saves signature to localStorage
   * @private
   */
  _save() {
    if (!this.hasSignature) {
      this._showToast('No signature to save', 'error');
      this._triggerEvent('error', { message: 'No signature to save' });
      return;
    }

    try {
      const dataUrl = this.toDataURL();
      localStorage.setItem('savedSignature', dataUrl);
      this._showToast('Signature saved', 'success');
      this._triggerEvent('save', { dataUrl });
    } catch (e) {
      this._showToast('Failed to save: ' + e.message, 'error');
      this._triggerEvent('error', { message: e.message });
    }
  }

  /**
   * Triggers a custom event
   * @private
   */
  _triggerEvent(eventName, detail) {
    const event = new CustomEvent('sigpad:' + eventName, {
      detail,
      bubbles: true,
      cancelable: true
    });
    this.container.dispatchEvent(event);
  }

  /**
   * Generates the final image with options
   * @private
   */
  _generateImage(format) {
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');

    const padding = this.options.addBorder ? 20 : 0;
    const hasCustomText = this.options.showCustomText && this.options.customText;
    const extraHeight = (this.options.showDate || hasCustomText) ? 30 : 0;

    tempCanvas.width = this.canvas.width + (padding * 2);
    tempCanvas.height = this.canvas.height + (padding * 2) + extraHeight;

    tempCtx.fillStyle = this.options.backgroundColor;
    tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);

    if (this.options.addBorder) {
      tempCtx.strokeStyle = this.options.dark ? '#9CA3AF' : '#000000';
      tempCtx.lineWidth = 2;
      tempCtx.strokeRect(
        padding / 2,
        padding / 2,
        tempCanvas.width - padding,
        tempCanvas.height - padding - extraHeight
      );
    }

    tempCtx.drawImage(this.canvas, padding, padding);

    if (extraHeight > 0) {
      tempCtx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      tempCtx.fillStyle = this.options.dark ? '#D1D5DB' : '#374151';

      const textY = tempCanvas.height - 15;

      if (hasCustomText) {
        tempCtx.textAlign = 'left';
        tempCtx.fillText(this.options.customText, padding, textY);
      }

      if (this.options.showDate) {
        const now = new Date();
        const dateString = now.toLocaleDateString() + ' ' + now.toLocaleTimeString();
        tempCtx.textAlign = 'right';
        tempCtx.fillText(dateString, tempCanvas.width - padding, textY);
      }
    }

    let mimeType;
    switch (format) {
      case 'jpeg':
        mimeType = 'image/jpeg';
        break;
      case 'svg':
        return this._createSVG();
      default:
        mimeType = 'image/png';
    }

    return tempCanvas.toDataURL(mimeType);
  }

  /**
   * Creates an SVG version of the signature
   * @private
   */
  _createSVG() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", this.canvas.width);
    svg.setAttribute("height", this.canvas.height);
    svg.setAttribute("viewBox", "0 0 " + this.canvas.width + " " + this.canvas.height);

    const rect = document.createElementNS(svgNS, "rect");
    rect.setAttribute("width", "100%");
    rect.setAttribute("height", "100%");
    rect.setAttribute("fill", this.options.backgroundColor);
    svg.appendChild(rect);

    for (const path of this.drawingHistory) {
      if (!path.length || path.length < 2) continue;

      const pathElement = document.createElementNS(svgNS, "path");
      let d = "M " + path[0].x + " " + path[0].y;

      // Use smooth curves in SVG output too
      if (path.length >= 3) {
        for (let i = 1; i < path.length - 1; i++) {
          const mx = (path[i].x + path[i + 1].x) / 2;
          const my = (path[i].y + path[i + 1].y) / 2;
          d += " Q " + path[i].x + " " + path[i].y + " " + mx + " " + my;
        }
        const last = path[path.length - 1];
        d += " L " + last.x + " " + last.y;
      } else {
        d += " L " + path[1].x + " " + path[1].y;
      }

      pathElement.setAttribute("d", d);
      pathElement.setAttribute("fill", "none");
      pathElement.setAttribute("stroke", path[0].color || this.options.penColor);
      pathElement.setAttribute("stroke-width", path[0].width || path[0].size);
      pathElement.setAttribute("stroke-linecap", "round");
      pathElement.setAttribute("stroke-linejoin", "round");

      svg.appendChild(pathElement);
    }

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], {type: "image/svg+xml;charset=utf-8"});

    return URL.createObjectURL(svgBlob);
  }

  /*** PUBLIC API ***/

  /**
   * Clears the signature pad
   * @return {SignaturePad} This instance for chaining
   */
  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.hasSignature = false;
    this.emptyMessage.style.display = 'flex';
    this.drawingHistory = [];
    this.redoStack = [];
    this.currentPath = [];
    this._updateButtonStates();
    this._showToast('Cleared', 'info');
    this._triggerEvent('clear');
    return this;
  }

  /**
   * Undoes the last stroke
   * @return {SignaturePad} This instance for chaining
   */
  undo() {
    if (this.drawingHistory.length === 0) return this;

    const removed = this.drawingHistory.pop();
    this.redoStack.push(removed);
    this._redrawCanvas();

    if (this.drawingHistory.length === 0) {
      this.hasSignature = false;
      this.emptyMessage.style.display = 'flex';
    }

    this._updateButtonStates();
    this._triggerEvent('undo');
    return this;
  }

  /**
   * Redoes the last undone stroke
   * @return {SignaturePad} This instance for chaining
   */
  redo() {
    if (this.redoStack.length === 0) return this;

    const restored = this.redoStack.pop();
    this.drawingHistory.push(restored);
    this._redrawCanvas();

    if (!this.hasSignature) {
      this.hasSignature = true;
      this.emptyMessage.style.display = 'none';
    }

    this._updateButtonStates();
    this._triggerEvent('redo');
    return this;
  }

  /**
   * Returns the signature as a data URL
   * @param {string} [format='png'] - The image format (png, jpeg, svg)
   * @return {string} The signature as a data URL
   */
  toDataURL(format = null) {
    if (!this.hasSignature) return '';
    format = format || this.options.format;
    return this._generateImage(format);
  }

  /**
   * Downloads the signature as an image
   * @param {string} [filename='signature'] - The name of the file
   * @param {string} [format=null] - The image format
   */
  download(filename = 'signature', format = null) {
    if (!this.hasSignature) {
      this._showToast('No signature to download', 'error');
      this._triggerEvent('error', { message: 'No signature to download' });
      return;
    }

    format = format || this.options.format;
    const dataUrl = this.toDataURL(format);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename + '.' + format;
    link.click();

    this._showToast('Downloaded as ' + format.toUpperCase(), 'success');
    this._triggerEvent('download', { dataUrl, filename, format });
  }

  /**
   * Loads a saved signature from localStorage
   * @return {boolean} Whether the signature was successfully loaded
   */
  load() {
    try {
      const savedSignature = localStorage.getItem('savedSignature');
      if (!savedSignature) {
        this._showToast('No saved signature found', 'error');
        this._triggerEvent('error', { message: 'No saved signature found' });
        return false;
      }

      const img = new Image();
      img.onload = () => {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.drawImage(img, 0, 0, this.canvas.width, this.canvas.height);
        this.hasSignature = true;
        this.emptyMessage.style.display = 'none';
        this.drawingHistory = [{ type: 'image', src: savedSignature }];
        this._updateButtonStates();
        this._showToast('Signature loaded', 'success');
        this._triggerEvent('load', { dataUrl: savedSignature });
      };
      img.src = savedSignature;
      return true;
    } catch (e) {
      this._showToast('Failed to load: ' + e.message, 'error');
      this._triggerEvent('error', { message: e.message });
      return false;
    }
  }

  /**
   * Sets an option
   * @param {string} name - The option name
   * @param {*} value - The option value
   * @return {SignaturePad} This instance for chaining
   */
  setOption(name, value) {
    this.options[name] = value;

    if (name === 'penColor') {
      this.ctx.strokeStyle = value;
    } else if (name === 'penSize') {
      this.ctx.lineWidth = value;
    } else if (name === 'height') {
      this.canvasContainer.style.height = value + 'px';
      this._resizeCanvas();
    } else if (name === 'width') {
      this._resizeCanvas();
    } else if (name === 'dark') {
      if (value) {
        this.container.classList.add('dark');
      } else {
        this.container.classList.remove('dark');
      }
    } else if (name === 'penCursor') {
      if (value) {
        this.canvas.classList.add('pen-cursor');
      } else {
        this.canvas.classList.remove('pen-cursor');
      }
    }

    return this;
  }

  /**
   * Sets multiple options
   * @param {Object} options - The options object
   * @return {SignaturePad} This instance for chaining
   */
  setOptions(options) {
    for (const [key, value] of Object.entries(options)) {
      this.setOption(key, value);
    }
    return this;
  }

  /**
   * Checks if the signature pad has a signature
   * @return {boolean} Whether the pad has a signature
   */
  isEmpty() {
    return !this.hasSignature;
  }

  /**
   * Enables the signature pad
   * @return {SignaturePad} This instance for chaining
   */
  enable() {
    this.canvas.style.pointerEvents = 'auto';
    this.container.classList.remove('sigpad-disabled');
    return this;
  }

  /**
   * Disables the signature pad
   * @return {SignaturePad} This instance for chaining
   */
  disable() {
    this.canvas.style.pointerEvents = 'none';
    this.container.classList.add('sigpad-disabled');
    return this;
  }

  /**
   * Destroys the signature pad instance and cleans up
   */
  destroy() {
    window.removeEventListener('resize', this._boundResizeHandler);
    document.removeEventListener('keydown', this._boundKeyHandler);

    this._triggerEvent('destroy');

    this.container.innerHTML = '';
    this.canvas = null;
    this.ctx = null;
    this.container = null;
  }
}

// Make it available in browser and as a module
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SignaturePad;
} else {
  window.SignaturePad = SignaturePad;
}
