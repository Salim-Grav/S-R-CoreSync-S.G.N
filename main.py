# -*- coding: utf-8 -*-
"""
مثال بسيط: إرسال طلب محادثة واحد إلى نموذج Mistral محلي عبر Ollama.
مجاني بالكامل — لا يحتاج MISTRAL_API_KEY ولا أي مفتاح مدفوع.

التثبيت (مرة واحدة):
  1. تثبيت Ollama من https://ollama.com
  2. تحميل نموذج Mistral:  ollama pull mistral
  3. تثبيت مكتبة Python:  pip install ollama

التشغيل من مجلد المشروع:
  python main.py

متطلبات الجهاز: حوالي 8GB ذاكرة كحد أدنى. بعد تحميل النموذج يعمل دون إنترنت.
"""

import sys

import ollama

sys.stdout.reconfigure(encoding="utf-8")


def main():
    response = ollama.chat(
        model="mistral",
        messages=[
            {"role": "user", "content": "عرّف بنفسك بجملة واحدة: ماذا تستطيع أن تفعل؟"}
        ],
    )
    print(response.message.content)


if __name__ == "__main__":
    main()
