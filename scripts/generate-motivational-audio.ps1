# Generate a 15-second copyright-free Hindi-inspired Motivational Cinematic Instrumental WAV
# Uses Raag Bhupali / heroic Bollywood-style uplifting pentatonic melody + warm pads + driving beat
$ErrorActionPreference = "Stop"

$outDir = Join-Path $PSScriptRoot "..\assets\reels"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$outPath = Join-Path $outDir "motivational-hindi-beat-15s.wav"

Add-Type -TypeDefinition @"
using System;
using System.IO;

public static class MotivationalSynth {
    public static void Generate(string path, double durationSec) {
        int sampleRate = 44100;
        int channels = 2;
        int totalSamples = (int)(sampleRate * durationSec);
        short[] pcm = new short[totalSamples * channels];

        // Uplifting Bollywood/Desi heroic progression (C major / Raag Bhupali: C D E G A)
        // 120 BPM => 1 beat = 0.5s, 1 bar = 2.0s
        double[][] chords = new double[][] {
            new double[] { 130.81, 196.00, 261.63, 329.63 }, // C5/Cmaj
            new double[] { 110.00, 164.81, 220.00, 261.63 }, // Am
            new double[] { 87.31,  130.81, 174.61, 220.00 }, // Fmaj
            new double[] { 98.00,  146.83, 196.00, 246.94 }  // Gmaj
        };

        // Rising motivational heroic lead notes (Hz) on eighth-note grid (0.25s steps)
        double[] melody = new double[] {
            523.25, 587.33, 659.25, 783.99, 659.25, 783.99, 880.00, 783.99,
            659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 1046.50, 880.00,
            783.99, 659.25, 783.99, 880.00, 1046.50, 880.00, 783.99, 659.25,
            587.33, 659.25, 783.99, 880.00, 1046.50, 1046.50, 1174.66, 1046.50
        };

        double twoPi = 2.0 * Math.PI;
        for (int i = 0; i < totalSamples; i++) {
            double t = (double)i / sampleRate;

            // Fade in (0.4s) & fade out (1.2s)
            double envMaster = 1.0;
            if (t < 0.4) envMaster = t / 0.4;
            else if (t > durationSec - 1.2) envMaster = Math.Max(0.0, (durationSec - t) / 1.2);

            // Warm cinematic pad (current bar chord)
            int barIdx = ((int)(t / 2.0)) % chords.Length;
            double barPos = (t % 2.0) / 2.0;
            double padEnv = 0.7 + 0.3 * Math.Sin(barPos * Math.PI);
            double padL = 0.0, padR = 0.0;
            double[] ch = chords[barIdx];
            for (int n = 0; n < ch.Length; n++) {
                double f = ch[n];
                double s1 = Math.Sin(twoPi * f * t) + 0.35 * Math.Sin(twoPi * (f * 2.0) * t);
                double s2 = Math.Sin(twoPi * (f * 1.003) * t) + 0.35 * Math.Sin(twoPi * (f * 2.003) * t);
                padL += s1;
                padR += s2;
            }
            padL *= 0.09 * padEnv;
            padR *= 0.09 * padEnv;

            // Heroic sitar/bell-like plucked motivational melody (0.25s step)
            int stepIdx = ((int)(t / 0.25)) % melody.Length;
            double stepT = t % 0.25;
            double melFreq = melody[stepIdx];
            double melEnv = Math.Exp(-stepT * 7.5) * (1.0 - Math.Exp(-stepT * 120.0));
            double mel = (Math.Sin(twoPi * melFreq * t) + 0.4 * Math.Sin(twoPi * melFreq * 2.0 * t) + 0.15 * Math.Sin(twoPi * melFreq * 3.0 * t)) * 0.20 * melEnv;

            // Driving motivational kick/dhol pulse every 0.5s (120 BPM)
            double beatT = t % 0.5;
            double kickFreq = 135.0 * Math.Exp(-beatT * 24.0) + 46.0;
            double kick = Math.Sin(twoPi * kickFreq * beatT) * Math.Exp(-beatT * 11.0) * 0.38;

            // Off-beat subtle rhythmic clap/snap pulse every 0.5s shifted by 0.25s
            double offT = (t + 0.25) % 0.5;
            double pulse = Math.Sin(twoPi * 880.0 * offT) * Math.Exp(-offT * 35.0) * 0.06;

            double sampleL = Math.Tanh((padL + mel * 0.95 + kick + pulse) * envMaster * 1.15);
            double sampleR = Math.Tanh((padR + mel * 1.05 + kick + pulse) * envMaster * 1.15);

            pcm[i * 2] = (short)(sampleL * 30000);
            pcm[i * 2 + 1] = (short)(sampleR * 30000);
        }

        using (var fs = new FileStream(path, FileMode.Create))
        using (var bw = new BinaryWriter(fs)) {
            int dataBytes = pcm.Length * 2;
            bw.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
            bw.Write(36 + dataBytes);
            bw.Write(System.Text.Encoding.ASCII.GetBytes("WAVE"));
            bw.Write(System.Text.Encoding.ASCII.GetBytes("fmt "));
            bw.Write(16);
            bw.Write((short)1); // PCM
            bw.Write((short)channels);
            bw.Write(sampleRate);
            bw.Write(sampleRate * channels * 2);
            bw.Write((short)(channels * 2));
            bw.Write((short)16);
            bw.Write(System.Text.Encoding.ASCII.GetBytes("data"));
            bw.Write(dataBytes);
            byte[] raw = new byte[dataBytes];
            Buffer.BlockCopy(pcm, 0, raw, 0, dataBytes);
            bw.Write(raw);
        }
    }
}
"@

[MotivationalSynth]::Generate($outPath, 15.0)
Get-Item $outPath | Select-Object Name, Length
