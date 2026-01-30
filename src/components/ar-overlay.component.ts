import { Component, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Highlight } from '../services/gemini.service';

@Component({
  selector: 'app-ar-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative w-full h-full overflow-hidden bg-black select-none" (click)="clearSelection()">
      <!-- Background Image -->
      <img [src]="imageSrc()" alt="Heritage Site" class="w-full h-full object-cover opacity-90" />
      
      <!-- Tech Grid Overlay for AR feel -->
      <div class="absolute inset-0 pointer-events-none opacity-20" 
           style="background-image: linear-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.1) 1px, transparent 1px); background-size: 40px 40px;">
      </div>

      <!-- Highlights -->
      @for (point of highlights(); track point.label) {
        <div 
          class="absolute group cursor-pointer transition-all duration-300"
          [class.z-50]="selectedHighlight() === point"
          [class.z-20]="selectedHighlight() !== point"
          [style.left.%]="point.x"
          [style.top.%]="point.y"
          (click)="handleHighlightClick($event, point)">
          
          <!-- Marker Visual -->
          <!-- Added ease-out and duration-300 for the subtle scale-up animation requested -->
          <div class="relative flex items-center justify-center w-12 h-12 -ml-6 -mt-6 transition-transform duration-300 ease-out"
               [class.scale-125]="selectedHighlight() === point">
            
            <!-- Outer Ring (Rotating) -->
            <div class="absolute inset-0 border-2 border-dashed rounded-full animate-[spin_4s_linear_infinite]"
                 [class.border-cyan-400]="selectedHighlight() === point"
                 [class.border-amber-400]="selectedHighlight() !== point"></div>
            
            <!-- Inner Dot -->
            <div class="w-4 h-4 rounded-full shadow-lg transition-colors duration-300"
                 [class.bg-cyan-500]="selectedHighlight() === point"
                 [class.bg-amber-500]="selectedHighlight() !== point"
                 [class.shadow-cyan-500]="selectedHighlight() === point"
                 [class.shadow-amber-500]="selectedHighlight() !== point"></div>

             <!-- Pulse Effect (only if not selected) -->
             @if (selectedHighlight() !== point) {
               <span class="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-20 animate-ping"></span>
             }
          </div>

          <!-- Label (Mini label always visible or on hover) -->
          @if (selectedHighlight() !== point) {
            <div class="absolute top-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap bg-black/50 text-white text-[10px] px-2 py-1 rounded backdrop-blur-sm pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
              {{ point.label }}
            </div>
          }
        </div>
      }

      <!-- Selected Detail Card (Floating near bottom or relative) -->
      @if (selectedHighlight(); as active) {
        <div class="absolute bottom-24 left-4 right-4 md:left-1/2 md:-translate-x-1/2 md:w-80 z-30 animate-fade-in-up" (click)="$event.stopPropagation()">
           <div class="bg-black/60 backdrop-blur-md border border-cyan-500/50 p-4 rounded-xl text-white shadow-[0_0_15px_rgba(6,182,212,0.3)]">
             <div class="flex items-start gap-3">
               <div class="w-10 h-10 rounded-full bg-cyan-900/50 flex items-center justify-center border border-cyan-500/30 text-cyan-400 shrink-0">
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-6 h-6">
                   <path d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm0 8.625a1.125 1.125 0 1 0 0 2.25 1.125 1.125 0 0 0 0-2.25ZM15.375 12a1.125 1.125 0 1 1 2.25 0 1.125 1.125 0 0 1-2.25 0ZM7.5 10.875a1.125 1.125 0 1 0 0 2.25 1.125 1.125 0 0 0 0-2.25Z" />
                 </svg>
               </div>
               
               <!-- Clickable text container to dismiss -->
               <div class="flex-1 cursor-pointer group/label" (click)="clearSelection()">
                 <h4 class="font-bold text-cyan-100 text-lg leading-tight group-hover/label:text-white transition-colors">{{ active.label }}</h4>
                 <p class="text-cyan-200/70 text-xs mt-1 group-hover/label:text-cyan-300 transition-colors">Tap to dismiss</p>
               </div>

               <button (click)="clearSelection()" class="text-white/50 hover:text-white shrink-0 p-1">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-5 h-5">
                   <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
                 </svg>
               </button>
             </div>
             <!-- Connecting line visual for aesthetic -->
             <div class="absolute -top-4 left-1/2 w-0.5 h-4 bg-gradient-to-t from-cyan-500/50 to-transparent"></div>
           </div>
        </div>
      }
    </div>
  `
})
export class ArOverlayComponent {
  imageSrc = input.required<string>();
  highlights = input<Highlight[]>([]);
  
  selectedHighlight = signal<Highlight | null>(null);

  handleHighlightClick(event: MouseEvent, point: Highlight) {
    event.stopPropagation();
    
    // Toggle logic: If clicking the currently selected point, deselect it.
    if (this.selectedHighlight() === point) {
        this.selectedHighlight.set(null);
    } else {
        // Otherwise, select it and play sound
        this.playFeedbackSound();
        this.selectedHighlight.set(point);
    }
  }

  clearSelection() {
    this.selectedHighlight.set(null);
  }

  private playFeedbackSound() {
    try {
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContext) return;
        
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(ctx.destination);

        // A short, high-tech 'blip' sound
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.15);
        
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);

        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.15);
    } catch (e) {
        // Fallback or silence if audio context is blocked
    }
  }
}