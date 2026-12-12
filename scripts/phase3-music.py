"""Render the original 32-bar Splendide loop. Requires numpy and lameenc."""
import math
from pathlib import Path
import numpy as np
import lameenc

# D major, two complementary phrases. Let notes ring across the loop seam.
sr = 44100
beat = 60/116
bars = 32
mix = np.zeros((round(beat*bars*4*sr),2))
prng = np.random.default_rng(3301)


def play(pos,note,beats,voice,gain,pan=0):
    span = beats*beat
    t = np.arange(round(span*sr))/sr
    p = math.tau*440*2**((note-69)/12)*t
    if voice=='pluck':
        wave = np.sin(p)+.39*np.sin(p*2.002)+.15*np.sin(p*3.001)+.04*np.sin(p*6.02)
        env = (1-np.exp(-t*140))*np.exp(-t*3.2)
    elif voice=='reed':
        q = p+.07*np.sin(math.tau*5*t)
        wave = np.sin(q)+.15*np.sin(2*q)+.08*np.sin(3*q)
        env = (1-np.exp(-t*27))*np.minimum(1,(span-t)*5)
    elif voice=='pad':
        wave = np.sin(p*.998)+np.sin(p*1.002)+.23*np.sin(p*2)
        env = np.sin(math.pi*t/span)**1.7
    elif voice=='bass':
        wave = np.sin(p)+.34*np.sin(p*2)+.11*np.sin(p*3)
        env = (1-np.exp(-t*48))*np.exp(-t*1.7)
    else:
        wave = prng.normal(0,.13,len(t))+np.sin(p+8*(1-np.exp(-t*60)))
        env = (1-np.exp(-t*240))*np.exp(-t*20)
    signal = wave*gain*env*np.minimum(1,(span-t)*15)
    start = round(pos*beat*sr)
    for channel in (0,1):
        stereo = math.sqrt((1+pan*(channel*2-1))/2)
        for offset,level in [(0,1),(.75*beat if channel==0 else beat,.13),(.16,.08)]:
            a = (start+round(offset*sr))%len(mix)
            size = min(len(signal),len(mix)-a)
            mix[a:a+size,channel] += stereo*level*signal[:size]
            if size<len(signal):
                mix[:len(signal)-size,channel] += stereo*level*signal[size:]


chords = [(38,54,57,61,64),(33,52,57,61,64),(35,54,57,62,66),(31,50,55,59,62),
          (38,54,57,62,66),(40,55,59,62,66),(31,55,59,62,69),(33,52,57,62,64)]
melody = [[74,76,78,81],[83,81,76],[78,74,73,71],[74,71,69],
          [66,69,74,76],[78,79,78,76],[74,71,74],[73,69],
          [81,78,76,74],[73,76,81],[83,81,78,74],[79,78,76],
          [74,76,78,81],[83,86,83],[81,79,78,74],[76,73,69]]
for bar in range(bars):
    start=bar*4
    low,*chord = chords[bar%8]
    for j,note in enumerate(chord):
        play(start-.55,note,5.3,'pad',.038,-.6+j*.4)
    for j,index in enumerate([0,1,2,3,1,2,3,2]):
        play(start+j/2,chord[index]+(12 if bar%8 in (4,6) else 0),2,'pluck',.101 if j%2 else .136,(-1)**j*.36)
    for j in (0,2):
        play(start+j,low+(7 if j else 0),2.3,'bass',.24)
        play(start+j,34,.55,'drum',.16)
    phrase=melody[bar%16]
    for j,note in enumerate(phrase):
        duration = 4/len(phrase)
        play(start+duration*j,note,duration+.12,'reed',.125,.08)
        if bar>=16 and j==0:play(start+.5,note+12,3,'pluck',.085,-.55)

encoder = lameenc.Encoder()
encoder.set_bit_rate(128)
encoder.set_in_sample_rate(sr)
encoder.set_channels(2)
encoder.set_quality(2)
audio=(np.tanh(mix*1.15)*30000).astype('<i2').tobytes()
output=Path(__file__).resolve().parents[1]/'client/assets/bgm/splendide.mp3'
output.write_bytes(encoder.encode(audio)+encoder.flush())
print(output.name,round(len(mix)/sr,2),'s')
