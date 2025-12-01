import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { API } from '@/App';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FileText, Printer } from 'lucide-react';

const PaymentPlanView = () => {
  const [searchParams] = useSearchParams();
  const lawsuitId = searchParams.get('id');
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (lawsuitId) {
      fetchPaymentPlan();
    }
  }, [lawsuitId]);

  const fetchPaymentPlan = async () => {
    try {
      const response = await axios.get(`${API}/lawsuits/${lawsuitId}/payment-plan`);
      setPaymentPlan(response.data);
    } catch (error) {
      console.error('Error fetching payment plan:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!paymentPlan) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-xl text-gray-600">Ödeme planı bulunamadı</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-5xl mx-auto">
        {/* Print Button */}
        <div className="mb-4 no-print">
          <Button onClick={handlePrint} className="bg-red-700 hover:bg-red-800">
            <Printer className="w-4 h-4 mr-2" />
            Yazdır / İndir
          </Button>
        </div>

        {/* Document */}
        <Card className="shadow-2xl border-4 border-red-700">
          <CardContent className="p-0 bg-white" id="payment-plan-document">
            {/* Ziraat Bankası Header */}
            <div className="bg-gradient-to-r from-red-700 to-red-800 text-white p-8">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  {/* Ziraat Logo Placeholder */}
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center">
                    <div className="text-red-700 font-bold text-2xl">Z</div>
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold">T.C. ZİRAAT BANKASI A.Ş.</h1>
                    <p className="text-red-100 text-sm">Türkiye'nin Bankası</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-red-100">Belge No</p>
                  <p className="font-bold text-lg">{paymentPlan.document_number}</p>
                </div>
              </div>
            </div>

            {/* Court Decision Banner */}
            <div className="bg-yellow-50 border-y-4 border-yellow-600 p-6 text-center">
              <div className="flex items-center justify-center mb-2">
                <svg className="w-12 h-12 text-yellow-700" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v3.586L7.707 9.293a1 1 0 00-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 10.586V7z" clipRule="evenodd" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-yellow-900 mb-1">{paymentPlan.document_title}</h2>
              <p className="text-yellow-800 font-semibold text-lg">{paymentPlan.document_subtitle}</p>
              <p className="text-yellow-700 mt-2">{paymentPlan.court.name}</p>
              <p className="text-yellow-700">Karar Tarihi: {paymentPlan.court.decision_date} | Karar No: {paymentPlan.court.decision_number}</p>
            </div>

            <div className="p-12">{/* Rest of content */}

            {/* Company Info */}
            <div className="mb-8 bg-red-50 p-6 rounded-lg border-2 border-red-200">
              <h2 className="text-xl font-bold text-red-900 mb-3">ALACAKLI ŞİRKET BİLGİLERİ</h2>
              <div className="space-y-1 text-gray-700">
                <p className="font-bold text-lg">{paymentPlan.company.name}</p>
                <p>{paymentPlan.company.address}</p>
                <p>Vergi Dairesi: {paymentPlan.company.tax_office}</p>
                <p>Vergi No: {paymentPlan.company.tax_number}</p>
                <p className="font-semibold text-red-700 mt-2">Yetkili: {paymentPlan.company.representative}</p>
              </div>
            </div>

            {/* Agreement Summary */}
            <div className="mb-8 bg-gradient-to-br from-green-50 to-green-100 p-6 rounded-lg border-3 border-green-600 shadow-lg">
              <h2 className="text-2xl font-bold text-green-900 mb-4 text-center">ALACAK VE TAKSİT ÖZETİ</h2>
              <div className="bg-white p-4 rounded-lg mb-4">
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div className="border-r border-gray-300">
                    <p className="text-gray-600 text-sm mb-1">Blokeli Hesap Bakiyesi</p>
                    <p className="text-2xl font-bold text-blue-700">{formatCurrency(paymentPlan.agreement.blocked_account_amount)}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm mb-1">Tahakkuk Eden Faiz</p>
                    <p className="text-2xl font-bold text-orange-700">{formatCurrency(paymentPlan.agreement.accrued_interest)}</p>
                  </div>
                </div>
              </div>
              <div className="bg-green-700 text-white p-4 rounded-lg text-center">
                <p className="text-sm mb-1">TOPLAM ALACAK TUTARI</p>
                <p className="text-4xl font-bold">{formatCurrency(paymentPlan.agreement.total_amount)}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="bg-white p-3 rounded text-center">
                  <p className="text-gray-600 text-xs">Taksit Sayısı</p>
                  <p className="text-2xl font-bold text-green-700">{paymentPlan.agreement.installment_count}</p>
                </div>
                <div className="bg-white p-3 rounded text-center">
                  <p className="text-gray-600 text-xs">Her Taksit</p>
                  <p className="text-2xl font-bold text-green-700">{formatCurrency(paymentPlan.agreement.installment_amount)}</p>
                </div>
              </div>
            </div>

            {/* Installment Schedule */}
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-4 bg-red-700 text-white p-3 rounded">TAKSİT PLANI VE ÖDEME BİLGİLERİ</h2>
              <table className="w-full border-collapse shadow-lg">
                <thead>
                  <tr className="bg-red-700 text-white">
                    <th className="border border-red-800 px-4 py-4 text-left">Taksit No</th>
                    <th className="border border-red-800 px-4 py-4 text-right">Tutar (TL)</th>
                    <th className="border border-red-800 px-4 py-4 text-center">Vade Tarihi</th>
                    <th className="border border-red-800 px-4 py-4 text-left">IBAN</th>
                    <th className="border border-red-800 px-4 py-4 text-center">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentPlan.agreement.installments.map((installment, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-red-50' : 'bg-white'}>
                      <td className="border border-gray-300 px-4 py-4 font-bold text-red-700">
                        {installment.number}. TAKSİT
                      </td>
                      <td className="border border-gray-300 px-4 py-4 text-right font-bold text-lg text-green-700">
                        {formatCurrency(installment.amount)}
                      </td>
                      <td className="border border-gray-300 px-4 py-4 text-center font-bold text-gray-800">
                        {installment.due_date}
                      </td>
                      <td className="border border-gray-300 px-4 py-4 font-mono text-sm text-blue-700">
                        {installment.iban}
                      </td>
                      <td className="border border-gray-300 px-4 py-4 text-center">
                        <span className="px-3 py-1 bg-yellow-400 text-yellow-900 rounded-full text-sm font-bold">
                          {installment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-gradient-to-r from-green-700 to-green-800 text-white font-bold">
                    <td className="border border-green-800 px-4 py-4 text-lg">GENEL TOPLAM</td>
                    <td className="border border-green-800 px-4 py-4 text-right text-2xl">
                      {formatCurrency(paymentPlan.agreement.total_amount)}
                    </td>
                    <td className="border border-green-800 px-4 py-4" colSpan="3"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Legal Basis */}
            <div className="mb-8 bg-gray-50 border-l-4 border-red-700 p-6 rounded">
              <h2 className="text-xl font-bold text-red-900 mb-4 flex items-center">
                <svg className="w-6 h-6 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.715-5.349L11 6.477V16h2a1 1 0 110 2H7a1 1 0 110-2h2V6.477L6.237 7.582l1.715 5.349a1 1 0 01-.285 1.05A3.989 3.989 0 015 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1zm-5 8.274l-.818 2.552c.25.112.526.174.818.174.292 0 .569-.062.818-.174L5 10.274zm10 0l-.818 2.552c.25.112.526.174.818.174.292 0 .569-.062.818-.174L15 10.274z" clipRule="evenodd" />
                </svg>
                HUKUKİ DAYANAK VE ŞARTLAR
              </h2>
              <ol className="list-decimal list-inside space-y-3 text-gray-700 text-sm leading-relaxed">
                {paymentPlan.legal_basis.map((term, index) => (
                  <li key={index} className="pl-2">
                    <span className="font-medium">{term}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Execution Clause */}
            <div className="mb-8 bg-yellow-100 border-4 border-yellow-600 p-6 rounded-lg">
              <div className="flex items-start space-x-3">
                <svg className="w-8 h-8 text-yellow-700 flex-shrink-0 mt-1" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <div>
                  <h3 className="text-lg font-bold text-yellow-900 mb-2">MAHKEME KARARI - İCRA EMRİ</h3>
                  <p className="text-gray-800 leading-relaxed font-medium">
                    {paymentPlan.execution_clause}
                  </p>
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div className="mt-12 pt-8 border-t-4 border-red-700">
              <div className="bg-gray-50 p-6 rounded-lg mb-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4 text-center">MAHKEME ONAYI</h3>
                <div className="text-center space-y-2">
                  <p className="font-bold text-red-800">{paymentPlan.signatures.court}</p>
                  <div className="h-20 border-b-2 border-gray-400 my-4 mx-auto w-64"></div>
                  <p className="font-semibold">{paymentPlan.signatures.judge}</p>
                  <p className="text-sm text-gray-600">{paymentPlan.signatures.clerk}</p>
                  <p className="text-xs text-gray-500 mt-2">Tarih: {paymentPlan.document_date}</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-8">
                <div className="text-center bg-red-50 p-6 rounded-lg">
                  <h4 className="font-bold text-red-900 mb-4">BANKA TEMSİLCİSİ</h4>
                  <div className="h-24 border-b-2 border-red-700 mb-2"></div>
                  <p className="font-bold text-gray-800">{paymentPlan.signatures.bank_representative}</p>
                  <p className="text-sm text-gray-600 mt-1">T.C. Ziraat Bankası A.Ş.</p>
                  <p className="text-sm text-gray-600">Kaşe ve İmza</p>
                </div>
                <div className="text-center bg-orange-50 p-6 rounded-lg">
                  <h4 className="font-bold text-orange-900 mb-4">ŞİRKET TEMSİLCİSİ</h4>
                  <div className="h-24 border-b-2 border-orange-700 mb-2"></div>
                  <p className="font-bold text-gray-800">{paymentPlan.signatures.company_representative}</p>
                  <p className="text-sm text-gray-600 mt-1">E.P.A Lojistik ve İlaç Taşıma</p>
                  <p className="text-sm text-gray-600">Kaşe ve İmza</p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-8 pt-6 border-t-2 border-gray-300 bg-red-700 text-white p-4 rounded text-center">
              <p className="font-semibold">Bu belge Ankara 3. İdari Tam Yargı Mahkemesi kararı ile EMREDİLMİŞTİR.</p>
              <p className="text-sm mt-2 text-red-100">Elektronik ortamda oluşturulmuştur ve yasal olarak geçerlidir.</p>
              <p className="text-sm text-red-100">Belge Oluşturma Tarihi: {new Date().toLocaleDateString('tr-TR', { 
                day: '2-digit', 
                month: 'long', 
                year: 'numeric' 
              })}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
          #payment-plan-document {
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default PaymentPlanView;
