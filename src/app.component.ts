import { Component, ElementRef, ViewChild, signal, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GeminiService, HeritageResponse } from './services/gemini.service';
import { ArOverlayComponent } from './components/ar-overlay.component';

export type SupportedLanguage = 'en' | 'hi' | 'kn' | 'ta' | 'ml' | 'te' | 'mr';

interface VoiceGroup {
  name: string;
  voices: SpeechSynthesisVoice[];
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ArOverlayComponent, FormsModule],
  templateUrl: './app.component.html',
  styles: [`
    @keyframes scan {
      0% { top: -25%; opacity: 0; }
      50% { opacity: 1; }
      100% { top: 125%; opacity: 0; }
    }
    @keyframes wave {
      0%, 100% { height: 10%; }
      50% { height: 100%; }
    }
    .wave-bar {
      animation: wave 1s ease-in-out infinite;
    }
  `]
})
export class AppComponent {
  private geminiService = inject(GeminiService);

  // State Signals
  isProcessing = signal(false);
  error = signal<string | null>(null);
  currentResult = signal<HeritageResponse | null>(null);
  displayImage = signal<string>('');
  showCamera = signal(false);
  
  // UI State
  language = signal<SupportedLanguage>('en');
  showLanguageMenu = signal(false);
  isPlaying = signal(false);
  isSheetOpen = signal(false);
  showHistory = signal(false);
  showAudioSettings = signal(false);
  
  // Audio State
  speechRate = signal(0.9); // Slightly slower for narration
  speechPitch = signal(1.0);
  
  // Grouped voices for UI (Cloud vs Local)
  availableVoiceGroups = signal<VoiceGroup[]>([]);
  selectedVoice = signal<SpeechSynthesisVoice | null>(null);
  
  // Playback Queue State
  sentenceQueue: string[] = [];
  currentSentenceIndex = signal(-1);
  currentSpokenSentence = signal('');
  
  // History
  visitedSites = signal<HeritageResponse[]>([]);

  // Camera
  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  private stream: MediaStream | null = null;
  private speechSynthesis = window.speechSynthesis;
  private utterance: SpeechSynthesisUtterance | null = null;
  private allVoices: SpeechSynthesisVoice[] = [];

  // Language Config
  languages: { code: SupportedLanguage; label: string; locale: string; region: string }[] = [
    { code: 'en', label: 'English', locale: 'en-US', region: 'Global' },
    { code: 'hi', label: 'Hindi', locale: 'hi-IN', region: 'North India' },
    { code: 'kn', label: 'Kannada', locale: 'kn-IN', region: 'Karnataka' },
    { code: 'ta', label: 'Tamil', locale: 'ta-IN', region: 'Tamil Nadu' },
    { code: 'ml', label: 'Malayalam', locale: 'ml-IN', region: 'Kerala' },
    { code: 'te', label: 'Telugu', locale: 'te-IN', region: 'Andhra & Telangana' },
    { code: 'mr', label: 'Marathi', locale: 'mr-IN', region: 'Maharashtra' }
  ];

  constructor() {
    // Initialize voices
    if (typeof window !== 'undefined') {
        this.loadVoices();
        if (window.speechSynthesis.onvoiceschanged !== undefined) {
            window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
        }
    }
    
    // Effect to update available voices when language changes
    effect(() => {
       this.updateVoiceList(this.language());
    }, { allowSignalWrites: true });
  }
  
  loadVoices() {
      // Get all available voices from the browser/OS
      this.allVoices = this.speechSynthesis.getVoices();
      this.updateVoiceList(this.language());
  }
  
  updateVoiceList(langCode: SupportedLanguage) {
      const langConfig = this.languages.find(l => l.code === langCode);
      if (!langConfig) return;

      const locale = langConfig.locale; // e.g. 'hi-IN'
      const shortCode = locale.split('-')[0]; // e.g. 'hi'
      
      // 1. Filter voices compatible with this language
      const filtered = this.allVoices.filter(v => 
          v.lang === locale || v.lang.startsWith(shortCode)
      );

      // 2. Identify "Cloud" or "High Quality" voices
      // Browsers (Chrome/Edge) often expose Google/Microsoft cloud voices with specific names
      const isEnhanced = (v: SpeechSynthesisVoice) => {
          const name = v.name.toLowerCase();
          return name.includes('google') || 
                 name.includes('online') || 
                 name.includes('natural') || 
                 name.includes('premium') || 
                 name.includes('enhanced') ||
                 (v as any).localService === false; // Chrome specific property
      };

      const cloudVoices: SpeechSynthesisVoice[] = [];
      const deviceVoices: SpeechSynthesisVoice[] = [];

      filtered.forEach(v => {
          if (isEnhanced(v)) {
              cloudVoices.push(v);
          } else {
              deviceVoices.push(v);
          }
      });

      // 3. Create Groups
      const groups: VoiceGroup[] = [];
      
      if (cloudVoices.length > 0) {
          groups.push({ name: 'Enhanced (Cloud)', voices: cloudVoices });
      }
      if (deviceVoices.length > 0) {
          groups.push({ name: 'Standard (Device)', voices: deviceVoices });
      }

      this.availableVoiceGroups.set(groups);
      
      // 4. Auto-select the best voice
      // Prefer Cloud voices if available, otherwise first device voice
      if (cloudVoices.length > 0) {
          // Try to pick the one matching the exact locale first (e.g. hi-IN over hi)
          const exactMatch = cloudVoices.find(v => v.lang === locale);
          this.selectedVoice.set(exactMatch || cloudVoices[0]);
      } else if (deviceVoices.length > 0) {
           const exactMatch = deviceVoices.find(v => v.lang === locale);
          this.selectedVoice.set(exactMatch || deviceVoices[0]);
      } else {
          this.selectedVoice.set(null);
      }
  }

  currentStory = computed(() => {
    const r = this.currentResult();
    const lang = this.language();
    if (!r) return '';
    
    switch (lang) {
      case 'hi': return r.storyHi;
      case 'kn': return r.storyKn;
      case 'ta': return r.storyTa;
      case 'ml': return r.storyMl;
      case 'te': return r.storyTe;
      case 'mr': return r.storyMr;
      default: return r.storyEn;
    }
  });

  currentLanguageLabel = computed(() => {
    const currentCode = this.language();
    const found = this.languages.find(l => l.code === currentCode);
    return found ? found.label : 'English';
  });

  async handleFileInput(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      await this.processImageFile(file);
    }
  }

  async processImageFile(file: File) {
    this.resetState(false);
    this.isProcessing.set(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64Data = (e.target?.result as string).split(',')[1];
      this.displayImage.set(e.target?.result as string);
      this.closeCamera(); 
      
      try {
        const result = await this.geminiService.identifyHeritageSite(base64Data);
        if (result.isHeritageSite) {
          this.currentResult.set(result);
          this.addToHistory(result);
          setTimeout(() => this.isSheetOpen.set(false), 500); 
        } else {
          this.error.set("This doesn't look like a known heritage site. Try getting closer or a different angle.");
        }
      } catch (err) {
        this.error.set("Failed to identify the site. Please check your connection and try again.");
      } finally {
        this.isProcessing.set(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async triggerCamera() {
    this.error.set(null);
    this.showCamera.set(true);
    this.displayImage.set('');
    this.currentResult.set(null);

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      setTimeout(() => {
        if (this.videoElement) {
          this.videoElement.nativeElement.srcObject = this.stream;
        }
      }, 100);
    } catch (err) {
      console.error(err);
      this.showCamera.set(false);
      this.error.set("Camera access denied or unavailable.");
    }
  }

  captureImage() {
    if (!this.videoElement) return;
    
    const canvas = document.createElement('canvas');
    canvas.width = this.videoElement.nativeElement.videoWidth;
    canvas.height = this.videoElement.nativeElement.videoHeight;
    canvas.getContext('2d')?.drawImage(this.videoElement.nativeElement, 0, 0);
    
    const dataUrl = canvas.toDataURL('image/jpeg');
    this.displayImage.set(dataUrl);
    this.closeCamera();
    
    const base64Data = dataUrl.split(',')[1];
    this.identifyFromBase64(base64Data);
  }

  closeCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }

  async identifyFromBase64(base64Data: string) {
    this.isProcessing.set(true);
    this.error.set(null);
    try {
      const result = await this.geminiService.identifyHeritageSite(base64Data);
      if (result.isHeritageSite) {
        this.currentResult.set(result);
        this.addToHistory(result);
      } else {
        this.error.set("Could not identify a heritage site in this photo.");
      }
    } catch (err) {
      this.error.set("An error occurred during identification.");
    } finally {
      this.isProcessing.set(false);
    }
  }

  setLanguage(lang: SupportedLanguage) {
    this.stopAudio();
    this.language.set(lang);
    this.showLanguageMenu.set(false);
    // Voice list update handled by effect()
  }
  
  toggleLanguageMenu() {
    this.showLanguageMenu.update(v => !v);
  }
  
  updateSelectedVoice(voiceName: string) {
      // Look in the global voice list because availableVoices is now grouped
      const voice = this.allVoices.find(v => v.name === voiceName);
      if (voice) {
          this.selectedVoice.set(voice);
          
          // Stop any active speech
          this.stopAudio(); 

          // Play short preview
          const sampleText = this.getSamplePhrase(this.language());
          const previewUtterance = new SpeechSynthesisUtterance(sampleText);
          previewUtterance.voice = voice;
          previewUtterance.lang = voice.lang;
          previewUtterance.rate = this.speechRate();
          previewUtterance.pitch = this.speechPitch();
          
          this.speechSynthesis.speak(previewUtterance);
      }
  }

  getSamplePhrase(langCode: SupportedLanguage): string {
    switch (langCode) {
      case 'hi': return 'नमस्ते। मैं आपको इस मंदिर और इसके देवता की कहानी सुना सकता हूँ।';
      case 'kn': return 'ನಮಸ್ಕಾರ. ನಾನು ಈ ದೇವಾಲಯ ಮತ್ತು ಇಲ್ಲಿನ ದೇವರ ಇತಿಹಾಸವನ್ನು ವಿವರಿಸಬಲ್ಲೆ.';
      case 'ta': return 'வணக்கம். இந்த கோவில் மற்றும் இறைவனின் வரலாற்றை நான் உங்களுக்கு சொல்கிறேன்.';
      case 'ml': return 'നമസ്കാരം. ഈ ക്ഷേത്രത്തെക്കുറിച്ചും പ്രതിഷ്ഠയെക്കുറിച്ചുമുള്ള ചരിത്രം ഞാൻ പറയാം.';
      case 'te': return 'నమస్కారం. నేను ఈ ఆలయం మరియు దేవుని చరిత్రను మీకు చెప్పగలను.';
      case 'mr': return 'नमस्कार. मी तुम्हाला या मंदिराची आणि देवाची कथा सांगू शकतो.';
      default: return 'Hello. I can tell you the origin story and significance of this site.';
    }
  }

  toggleSheet() {
    this.isSheetOpen.update(v => !v);
  }
  
  toggleAudioSettings() {
      this.showAudioSettings.update(v => !v);
  }

  resetState(clearHistory = false) {
    this.stopAudio();
    this.currentResult.set(null);
    this.displayImage.set('');
    this.error.set(null);
    this.isSheetOpen.set(false);
    this.showCamera.set(false);
    this.closeCamera(); 
  }

  loadSite(site: HeritageResponse) {
      this.currentResult.set(site);
      this.isSheetOpen.set(true);
      if (!this.displayImage()) {
         this.displayImage.set('https://picsum.photos/800/600?grayscale');
      }
  }

  private addToHistory(site: HeritageResponse) {
    this.visitedSites.update(sites => {
      if (sites.some(s => s.siteName === site.siteName)) return sites;
      return [site, ...sites];
    });
  }

  toggleAudio() {
    if (this.isPlaying()) {
      this.stopAudio();
    } else {
      this.playAudio();
    }
  }

  playAudio() {
    this.stopAudio(); // Reset state
    const text = this.currentStory();
    if (!text) return;

    // Intelligent Chunking: Split by sentence delimiters (., !, ?, and Hindi/Indian |)
    // This creates a natural pause between sentences, making it sound less robotic.
    this.sentenceQueue = text.match(/[^.!?।\n]+[.!?।\n]+/g) || [text];
    this.currentSentenceIndex.set(-1);
    
    this.isPlaying.set(true);
    this.playNextSentence();
  }

  playNextSentence() {
    if (!this.isPlaying()) return;

    const nextIndex = this.currentSentenceIndex() + 1;
    if (nextIndex >= this.sentenceQueue.length) {
      this.isPlaying.set(false);
      this.currentSentenceIndex.set(-1);
      this.currentSpokenSentence.set('');
      return;
    }

    this.currentSentenceIndex.set(nextIndex);
    const sentence = this.sentenceQueue[nextIndex].trim();
    this.currentSpokenSentence.set(sentence);

    if (!sentence) {
        this.playNextSentence();
        return;
    }

    this.utterance = new SpeechSynthesisUtterance(sentence);
    
    const voice = this.selectedVoice();
    if (voice) {
        this.utterance.voice = voice;
        this.utterance.lang = voice.lang;
    } else {
        const currentLang = this.languages.find(l => l.code === this.language());
        if (currentLang) this.utterance.lang = currentLang.locale;
    }
    
    this.utterance.rate = this.speechRate();
    this.utterance.pitch = this.speechPitch();

    this.utterance.onend = () => {
       // Small natural pause between sentences handled by the async nature/event loop
       // or explicit timeout if needed, but usually onend is enough.
       this.playNextSentence(); 
    };
    
    this.utterance.onerror = (e) => {
        console.error('Speech Error', e);
        this.isPlaying.set(false);
    };

    this.speechSynthesis.speak(this.utterance);
  }

  stopAudio() {
    if (this.speechSynthesis.speaking) {
      this.speechSynthesis.cancel();
    }
    this.isPlaying.set(false);
    this.currentSentenceIndex.set(-1);
    this.currentSpokenSentence.set('');
    this.sentenceQueue = [];
  }
  
  onRateChange(event: Event) {
      const val = parseFloat((event.target as HTMLInputElement).value);
      this.speechRate.set(val);
      // Restart current sentence if playing to apply effect immediately
      if(this.isPlaying()) {
          this.speechSynthesis.cancel();
          this.currentSentenceIndex.update(i => i - 1); // Replay current
          this.playNextSentence();
      }
  }
  
  onPitchChange(event: Event) {
      const val = parseFloat((event.target as HTMLInputElement).value);
      this.speechPitch.set(val);
       if(this.isPlaying()) {
          this.speechSynthesis.cancel();
          this.currentSentenceIndex.update(i => i - 1); // Replay current
          this.playNextSentence();
      }
  }
}