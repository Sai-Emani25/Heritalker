import { Injectable } from '@angular/core';
import { GoogleGenAI, Type, Schema } from '@google/genai';

export interface Highlight {
  label: string;
  x: number;
  y: number;
}

export interface HeritageResponse {
  siteName: string;
  location: string;
  storyEn: string;
  storyHi: string;
  storyKn: string;
  storyTa: string;
  storyMl: string;
  storyTe: string;
  storyMr: string;
  highlights: Highlight[];
  isHeritageSite: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env['API_KEY'] || '' });
  }

  async identifyHeritageSite(base64Image: string): Promise<HeritageResponse> {
    const model = 'gemini-2.5-flash';

    const prompt = `
      Identify this image. Is it a heritage site, landmark, or historical place (especially in India)?
      If yes, provide:
      1. The name of the site.
      2. Its location (City, State).
      3. An engaging, narrative-style 300-350 word story. 
         You MUST include the following details in the flow of the story:
         - **Introduction**: Set the scene.
         - **Deity & Significance**: If this is a temple or religious site, explicitly identify the main God/Deity. Explain their significance, powers, or what they represent.
         - **Origin Story**: Explain how this structure came to be. Who built it? Why? Is there a mythological legend or interesting historical fact about its creation?
         
         CRITICAL: Write this text specifically for Text-to-Speech. Do NOT use markdown formatting (like bold/italics). Use natural punctuation (commas, periods) to indicate pauses.
         
      4. Translate this EXACT rich story into the following languages, ensuring they sound natural when spoken (conversational/narrative tone): 
         - Hindi (storyHi)
         - Kannada (storyKn)
         - Tamil (storyTa)
         - Malayalam (storyMl)
         - Telugu (storyTe)
         - Marathi (storyMr)
      5. A list of 3-5 visual highlights (architectural features, carvings, etc.) visible in the image with their approximate X/Y coordinates as percentages (0-100) from top-left.
      
      If it is NOT a heritage site or landmark, set isHeritageSite to false and leave other fields empty.
    `;

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        isHeritageSite: { type: Type.BOOLEAN },
        siteName: { type: Type.STRING },
        location: { type: Type.STRING },
        storyEn: { type: Type.STRING },
        storyHi: { type: Type.STRING },
        storyKn: { type: Type.STRING },
        storyTa: { type: Type.STRING },
        storyMl: { type: Type.STRING },
        storyTe: { type: Type.STRING },
        storyMr: { type: Type.STRING },
        highlights: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              x: { type: Type.NUMBER, description: "Horizontal position percentage (0-100)" },
              y: { type: Type.NUMBER, description: "Vertical position percentage (0-100)" }
            },
            required: ["label", "x", "y"]
          }
        }
      },
      required: ["isHeritageSite", "siteName", "storyEn", "storyHi", "storyKn", "storyTa", "storyMl", "storyTe", "storyMr", "highlights"]
    };

    try {
      const response = await this.ai.models.generateContent({
        model: model,
        contents: {
          parts: [
            { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
            { text: prompt }
          ]
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema
        }
      });

      const text = response.text;
      if (!text) throw new Error('No response from AI');
      return JSON.parse(text) as HeritageResponse;

    } catch (error) {
      console.error('Gemini API Error:', error);
      throw error;
    }
  }
}